"""
SignalRank — Learning Model ("Learnability" Engine)
====================================================
Analyzes the hiring_outcome table to understand which skills and
characteristics successful hires share, then dynamically adjusts
the Interview Agent's system prompt.

This is how SignalRank "learns" from each hiring cycle:
1. Fetch all candidates marked as 'hired'
2. Aggregate their skill_scores from assessments
3. Identify patterns (high-scoring skills, common strengths)
4. Return a prompt injection string for the Interview Agent

Endpoint:
- POST /api/learn/refresh → Manually trigger re-analysis
- GET  /api/learn/weights  → Get current interview weights
"""

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse
import json

from .utils.supabase_client import get_supabase_admin
from .utils.gemini_client import generate_text

router = APIRouter()

# Cache the weights in memory (refreshed via /api/learn/refresh)
_cached_weights: str = ""
_cached_stats: dict = {}


def _analyze_hiring_data() -> dict:
    """
    Analyze the hiring_outcome table to find patterns in successful hires.
    
    Returns a dict with:
        - skill_averages: {skill_name: avg_score}
        - top_skills: Sorted list of (skill, avg_score) tuples
        - total_hired: Number of hired candidates
        - common_strengths: Most frequent strengths across hired candidates
    """
    supabase = get_supabase_admin()

    # Method 1: Use the SQL function for skill aggregation
    try:
        result = supabase.rpc("get_hired_skill_stats").execute()
        skill_stats = result.data if result.data else []
    except Exception:
        skill_stats = []

    # Method 2: Fetch full data for richer analysis
    hired_data = (
        supabase.table("hiring_outcome")
        .select("*, assessments!inner(skill_scores, total_score, strengths, weaknesses, ai_summary)")
        .eq("hired", True)
        .execute()
    )

    records = hired_data.data if hired_data.data else []
    total_hired = len(records)

    if total_hired == 0:
        return {
            "skill_averages": {},
            "top_skills": [],
            "total_hired": 0,
            "common_strengths": [],
            "avg_total_score": 0,
        }

    # Aggregate skill scores
    skill_totals: dict[str, list[float]] = {}
    all_strengths: list[str] = []
    total_scores: list[int] = []

    for record in records:
        assessment = record.get("assessments", {})
        scores = assessment.get("skill_scores", {})
        if scores:
            for skill, score in scores.items():
                if skill not in skill_totals:
                    skill_totals[skill] = []
                try:
                    skill_totals[skill].append(float(score))
                except (ValueError, TypeError):
                    pass

        if assessment.get("total_score"):
            total_scores.append(assessment["total_score"])

        if assessment.get("strengths"):
            all_strengths.extend(assessment["strengths"])

    # Calculate averages
    skill_averages = {
        skill: round(sum(scores) / len(scores), 1)
        for skill, scores in skill_totals.items()
        if scores
    }

    # Sort by average score (descending)
    top_skills = sorted(skill_averages.items(), key=lambda x: x[1], reverse=True)

    # Find most common strengths
    strength_counts: dict[str, int] = {}
    for s in all_strengths:
        s_lower = s.lower().strip()
        strength_counts[s_lower] = strength_counts.get(s_lower, 0) + 1
    common_strengths = sorted(
        strength_counts.items(), key=lambda x: x[1], reverse=True
    )[:5]

    avg_total = round(sum(total_scores) / len(total_scores), 1) if total_scores else 0

    return {
        "skill_averages": skill_averages,
        "top_skills": top_skills,
        "total_hired": total_hired,
        "common_strengths": [s[0] for s in common_strengths],
        "avg_total_score": avg_total,
    }


def _generate_weight_prompt(stats: dict) -> str:
    """
    Convert hiring statistics into a natural language prompt injection
    for the Interview Agent.
    """
    if stats["total_hired"] == 0:
        return ""

    parts = [
        f"Based on analysis of {stats['total_hired']} successful hire(s):"
    ]

    if stats["top_skills"]:
        skill_lines = [
            f"  - {skill}: avg score {score}/100"
            for skill, score in stats["top_skills"][:8]
        ]
        parts.append(
            "Focus on these skills that successful hires excelled at:\n"
            + "\n".join(skill_lines)
        )

    if stats["common_strengths"]:
        parts.append(
            f"Common traits of successful hires: {', '.join(stats['common_strengths'])}"
        )

    if stats["avg_total_score"]:
        parts.append(
            f"Average total score of hired candidates: {stats['avg_total_score']}/100. "
            f"Use this as a benchmark — candidates scoring significantly below this "
            f"may need more probing questions."
        )

    return "\n".join(parts)


def get_interview_weights() -> str:
    """
    Get the current interview weights string for injection into the system prompt.
    This is called by interview_loop.py at the start of each interview.
    
    Returns:
        A formatted string describing ideal candidate traits, or empty string
        if no hiring data exists yet.
    """
    global _cached_weights, _cached_stats

    # If we have cached weights, return them
    if _cached_weights:
        return _cached_weights

    # Otherwise, compute fresh
    try:
        stats = _analyze_hiring_data()
        _cached_stats = stats
        _cached_weights = _generate_weight_prompt(stats)
        return _cached_weights
    except Exception:
        return ""


# ────────────────────────────────────────────────────────────
# Endpoint: Manually refresh learning weights
# ────────────────────────────────────────────────────────────
@router.post("/api/learn/refresh")
async def refresh_weights(request: Request):
    """
    Re-analyze the hiring_outcome table and update cached weights.
    Call this after new hiring decisions are made.
    
    Returns:
        - stats: Aggregated hiring statistics
        - prompt: The generated prompt injection string
        - total_hired: Number of hired candidates analyzed
    """
    global _cached_weights, _cached_stats

    try:
        stats = _analyze_hiring_data()
        _cached_stats = stats
        _cached_weights = _generate_weight_prompt(stats)

        return JSONResponse(
            content={
                "stats": {
                    "skill_averages": stats["skill_averages"],
                    "total_hired": stats["total_hired"],
                    "common_strengths": stats["common_strengths"],
                    "avg_total_score": stats["avg_total_score"],
                },
                "prompt": _cached_weights,
                "message": f"Learning weights refreshed from {stats['total_hired']} hired candidates.",
            }
        )
    except Exception as e:
        return JSONResponse(
            status_code=500,
            content={"error": f"Failed to refresh weights: {str(e)}"},
        )


# ────────────────────────────────────────────────────────────
# Endpoint: Get current weights (read-only)
# ────────────────────────────────────────────────────────────
@router.get("/api/learn/weights")
async def get_weights():
    """
    Get the current interview weights without re-computing.
    
    Returns:
        - prompt: Current weight prompt string
        - stats: Cached statistics
        - has_data: Whether any hiring data exists
    """
    weights = get_interview_weights()
    return JSONResponse(
        content={
            "prompt": weights,
            "stats": {
                "skill_averages": _cached_stats.get("skill_averages", {}),
                "total_hired": _cached_stats.get("total_hired", 0),
                "common_strengths": _cached_stats.get("common_strengths", []),
                "avg_total_score": _cached_stats.get("avg_total_score", 0),
            },
            "has_data": bool(weights),
        }
    )
