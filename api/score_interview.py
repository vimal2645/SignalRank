"""
SignalRank — Interview Scoring Engine
======================================
Reads the complete interview transcript after an interview ends,
sends it to Gemini for structured analysis, and saves skill scores
back to the assessments table as JSONB.

Endpoint:
- POST /api/score → Score a completed interview
"""

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

from .utils.supabase_client import get_supabase_admin
from .utils.gemini_client import generate_structured_output
from .utils.rag import store_embedding_for_assessment, query_job_context

router = APIRouter()

SCORING_SYSTEM_PROMPT = """You are an expert technical interview evaluator for SignalRank. Your job is to read an interview transcript and produce accurate, fair skill scores.

## Scoring Rules:
1. Score each skill from 1 to 100 (1 = no knowledge, 50 = adequate, 75 = strong, 90+ = exceptional).
2. Only score skills that were actually discussed in the interview.
3. Always include a "communication" score based on clarity, structure, and articulation.
4. Always include a "problem_solving" score based on analytical thinking demonstrated.
5. Be fair but rigorous — don't inflate scores for vague answers.
6. Provide a concise summary (2-3 sentences) of the candidate's overall performance.
7. List 2-3 specific strengths and 2-3 areas for improvement.

## Output Format:
Return a JSON object with this exact structure:
{
    "skill_scores": {
        "skill_name": score_number,
        ...
    },
    "total_score": weighted_average_number,
    "summary": "2-3 sentence summary",
    "strengths": ["strength 1", "strength 2"],
    "weaknesses": ["area for improvement 1", "area for improvement 2"]
}
"""


def _build_transcript_text(assessment_id: str) -> str:
    """
    Fetch all messages for an assessment and format as a readable transcript.
    """
    supabase = get_supabase_admin()
    result = (
        supabase.table("messages")
        .select("role, content, sequence_number")
        .eq("assessment_id", assessment_id)
        .order("sequence_number", desc=False)
        .execute()
    )

    if not result.data:
        return ""

    lines = []
    for msg in result.data:
        role_label = "AI Interviewer" if msg["role"] == "assistant" else "Candidate"
        lines.append(f"[{role_label}]: {msg['content']}")

    return "\n\n".join(lines)


@router.post("/api/score")
async def score_interview(request: Request):
    """
    Score a completed interview using Gemini structured output.
    
    Request body:
        - assessment_id: UUID of the assessment to score
    
    Returns:
        - skill_scores: JSONB object with per-skill scores
        - total_score: Weighted average (1-100)
        - summary: AI-generated performance summary
        - strengths: List of candidate strengths
        - weaknesses: List of improvement areas
    """
    body = await request.json()
    assessment_id = body.get("assessment_id")

    if not assessment_id:
        return JSONResponse(
            status_code=400,
            content={"error": "assessment_id is required"},
        )

    supabase = get_supabase_admin()

    # Verify assessment exists and is completed
    assessment = (
        supabase.table("assessments")
        .select("*, job_postings!inner(title, skills_required)")
        .eq("id", assessment_id)
        .single()
        .execute()
    )

    if not assessment.data:
        return JSONResponse(
            status_code=404,
            content={"error": "Assessment not found"},
        )

    if assessment.data.get("status") not in ("completed", "in_progress"):
        # Allow re-scoring of already scored assessments
        if assessment.data.get("status") == "scored":
            pass
        else:
            return JSONResponse(
                status_code=400,
                content={"error": f"Assessment status is '{assessment.data.get('status')}', expected 'completed'"},
            )

    # Build the transcript
    transcript = _build_transcript_text(assessment_id)
    if not transcript:
        return JSONResponse(
            status_code=400,
            content={"error": "No messages found for this assessment"},
        )

    # Get job context for better scoring
    job_info = assessment.data.get("job_postings", {})
    job_title = job_info.get("title", "Unknown Role")
    skills = job_info.get("skills_required", [])

    # Build the scoring prompt
    scoring_prompt = f"""## Interview Transcript for: {job_title}
## Expected Skills: {', '.join(skills) if skills else 'General technical assessment'}

---

{transcript}

---

Please evaluate this interview transcript and return structured scores."""

    # Get structured scores from Gemini
    try:
        scores = await generate_structured_output(
            prompt=scoring_prompt,
            system_instruction=SCORING_SYSTEM_PROMPT,
            temperature=0.2,  # Low temperature for consistent scoring
        )
    except Exception as e:
        return JSONResponse(
            status_code=500,
            content={"error": f"Scoring failed: {str(e)}"},
        )

    # Validate and extract scores
    skill_scores = scores.get("skill_scores", {})
    total_score = scores.get("total_score", 0)
    summary = scores.get("summary", "")
    strengths = scores.get("strengths", [])
    weaknesses = scores.get("weaknesses", [])

    # Clamp total_score to valid range
    total_score = max(0, min(100, int(total_score)))

    # Save scores to the assessment
    supabase.table("assessments").update(
        {
            "skill_scores": skill_scores,
            "total_score": total_score,
            "ai_summary": summary,
            "strengths": strengths,
            "weaknesses": weaknesses,
            "status": "scored",
        }
    ).eq("id", assessment_id).execute()

    # Generate and store embedding for future RAG
    try:
        await store_embedding_for_assessment(assessment_id)
    except Exception:
        pass  # Non-critical — embedding storage can fail gracefully

    return JSONResponse(
        content={
            "assessment_id": assessment_id,
            "skill_scores": skill_scores,
            "total_score": total_score,
            "summary": summary,
            "strengths": strengths,
            "weaknesses": weaknesses,
            "status": "scored",
        }
    )
