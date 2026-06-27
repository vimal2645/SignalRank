"""
RAG (Retrieval Augmented Generation) utilities.
Handles vector similarity search against Supabase pgvector
to inject relevant context into the AI interviewer's prompts.
"""

from api.utils.supabase_client import get_supabase_admin
from api.utils.gemini_client import generate_embedding


def query_job_context(job_id: str) -> dict:
    """
    Fetch the full job context for an interview session.
    Returns job details including description, requirements, skills, and custom system prompt.
    
    Args:
        job_id: UUID of the job posting
    
    Returns:
        Dict with job details or empty dict if not found
    """
    supabase = get_supabase_admin()
    result = (
        supabase.table("job_postings")
        .select("*")
        .eq("id", job_id)
        .single()
        .execute()
    )
    return result.data if result.data else {}


async def search_similar_jobs(query_text: str, match_count: int = 3) -> list[dict]:
    """
    RAG: Find similar job postings using vector similarity search.
    Used to enrich the AI's context with related job requirements.
    
    Args:
        query_text: Text to find similar jobs for
        match_count: Maximum number of results
    
    Returns:
        List of matching job records with similarity scores
    """
    embedding = await generate_embedding(query_text)
    supabase = get_supabase_admin()
    
    result = supabase.rpc(
        "match_job_context",
        {
            "query_embedding": embedding,
            "match_threshold": 0.5,
            "match_count": match_count,
        },
    ).execute()

    return result.data if result.data else []


async def search_candidate_history(
    query_text: str,
    candidate_id: str = None,
    match_count: int = 5,
) -> list[dict]:
    """
    RAG: Find similar past assessments for a candidate.
    Used to give the AI context about the candidate's previous performance.
    
    Args:
        query_text: Text to search for similar assessments
        candidate_id: Optional UUID to filter to a specific candidate
        match_count: Maximum number of results
    
    Returns:
        List of matching assessment records with similarity scores
    """
    embedding = await generate_embedding(query_text)
    supabase = get_supabase_admin()
    
    params = {
        "query_embedding": embedding,
        "match_threshold": 0.4,
        "match_count": match_count,
    }
    if candidate_id:
        params["target_candidate_id"] = candidate_id

    result = supabase.rpc("match_candidate_history", params).execute()
    return result.data if result.data else []


async def build_rag_context(job_id: str, candidate_id: str = None) -> str:
    """
    Build a complete RAG context string for the interview agent.
    Combines job details + candidate history into a structured context block.
    
    Args:
        job_id: UUID of the current job posting
        candidate_id: Optional UUID of the candidate
    
    Returns:
        Formatted context string to inject into the system prompt
    """
    context_parts = []

    # 1. Direct job context
    job = query_job_context(job_id)
    if job:
        context_parts.append(
            f"## Current Job Details\n"
            f"- **Title**: {job.get('title', 'N/A')}\n"
            f"- **Company**: {job.get('company', 'N/A')}\n"
            f"- **Description**: {job.get('description', 'N/A')}\n"
            f"- **Required Skills**: {', '.join(job.get('skills_required', []))}\n"
            f"- **Requirements**: {', '.join(job.get('requirements', []))}\n"
            f"- **Experience Level**: {job.get('experience_level', 'mid')}\n"
        )

    # 2. Candidate history (if available)
    if candidate_id and job:
        history = await search_candidate_history(
            query_text=job.get("description", ""),
            candidate_id=candidate_id,
            match_count=3,
        )
        if history:
            context_parts.append("## Candidate's Past Performance\n")
            for h in history:
                scores = h.get("skill_scores", {})
                score_str = ", ".join(
                    f"{k}: {v}" for k, v in scores.items()
                ) if scores else "No scores available"
                context_parts.append(
                    f"- Previous assessment (score: {h.get('total_score', 'N/A')}): {score_str}\n"
                    f"  Summary: {h.get('ai_summary', 'N/A')}\n"
                )

    if not context_parts:
        return "No additional context available."

    return "\n".join(context_parts)


async def store_embedding_for_job(job_id: str) -> bool:
    """
    Generate and store an embedding for a job posting.
    Call this when a new job is created or updated.
    
    Args:
        job_id: UUID of the job posting
    
    Returns:
        True if successful
    """
    job = query_job_context(job_id)
    if not job:
        return False

    # Build embedding text from job fields
    embed_text = (
        f"{job.get('title', '')} "
        f"{job.get('description', '')} "
        f"{' '.join(job.get('requirements', []))} "
        f"{' '.join(job.get('skills_required', []))}"
    )

    embedding = await generate_embedding(embed_text)
    supabase = get_supabase_admin()
    supabase.table("job_postings").update(
        {"embedding": embedding}
    ).eq("id", job_id).execute()

    return True


async def store_embedding_for_assessment(assessment_id: str) -> bool:
    """
    Generate and store an embedding for a completed assessment.
    Call this after scoring is complete.
    
    Args:
        assessment_id: UUID of the assessment
    
    Returns:
        True if successful
    """
    supabase = get_supabase_admin()
    result = (
        supabase.table("assessments")
        .select("*")
        .eq("id", assessment_id)
        .single()
        .execute()
    )
    assessment = result.data
    if not assessment:
        return False

    # Build embedding text from assessment fields
    scores = assessment.get("skill_scores", {})
    score_str = ", ".join(f"{k}: {v}" for k, v in scores.items()) if scores else ""
    embed_text = (
        f"{assessment.get('ai_summary', '')} "
        f"Skills: {score_str} "
        f"Score: {assessment.get('total_score', '')}"
    )

    embedding = await generate_embedding(embed_text)
    supabase.table("assessments").update(
        {"embedding": embedding}
    ).eq("id", assessment_id).execute()

    return True
