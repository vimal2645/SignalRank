"""
SignalRank — Job Postings API
==============================
CRUD endpoints for job postings. Hirers use these to create/manage jobs.

Auth: POST/PUT/DELETE require a valid Supabase JWT (Bearer token).
      Only recruiter/admin roles may mutate jobs.
      Updates/deletes are scoped to the job's owner unless user is admin.

Endpoints:
  POST   /api/jobs          → Create a new job posting
  GET    /api/jobs          → List jobs (active only by default; ?all=true for management)
  GET    /api/jobs/{job_id} → Get a single job
  PUT    /api/jobs/{job_id} → Update a job (owner or admin)
  DELETE /api/jobs/{job_id} → Deactivate (soft-delete) a job (owner or admin)
"""

from fastapi import APIRouter, Request, HTTPException
from fastapi.responses import JSONResponse

from .utils.supabase_client import get_supabase_admin
from .utils.rag import store_embedding_for_job

router = APIRouter()


# ─── Auth helper ─────────────────────────────────────────────

async def _require_recruiter(request: Request) -> dict:
    """
    Validate Supabase JWT from Authorization header.
    Returns {"id": user_id, "role": role} for recruiter/admin users.
    Raises HTTPException 401/403 otherwise.
    """
    auth = request.headers.get("Authorization", "")
    if not auth.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Authentication required")

    token = auth[7:]
    supabase = get_supabase_admin()

    try:
        user_resp = supabase.auth.get_user(token)
        user = user_resp.user
        if not user:
            raise HTTPException(status_code=401, detail="Invalid token")
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=401, detail=f"Auth error: {e}")

    # Fetch role from profiles
    profile = (
        supabase.table("profiles")
        .select("role")
        .eq("id", user.id)
        .single()
        .execute()
    )
    role = profile.data.get("role") if profile.data else None
    if role not in ("recruiter", "admin"):
        raise HTTPException(
            status_code=403,
            detail="Only recruiter or admin accounts can manage job postings",
        )

    return {"id": user.id, "role": role}


# ─── Endpoints ───────────────────────────────────────────────

@router.post("/api/jobs")
async def create_job(request: Request):
    """Create a new job posting. Requires recruiter/admin JWT."""
    current_user = await _require_recruiter(request)
    body = await request.json()

    title = body.get("title", "").strip()
    company = body.get("company", "").strip()
    description = body.get("description", "").strip()

    if not title or not company or not description:
        return JSONResponse(
            status_code=400,
            content={"error": "title, company, and description are required"},
        )

    supabase = get_supabase_admin()
    job_data = {
        "title": title,
        "company": company,
        "description": description,
        "requirements": body.get("requirements", []),
        "skills_required": body.get("skills_required", []),
        "experience_level": body.get("experience_level", "mid"),
        "interview_config": body.get(
            "interview_config",
            {"max_questions": 10, "focus_areas": [], "difficulty": "adaptive"},
        ),
        "is_active": True,
        "created_by": current_user["id"],
    }
    if body.get("system_prompt"):
        job_data["system_prompt"] = body["system_prompt"]

    result = supabase.table("job_postings").insert(job_data).execute()
    if not result.data:
        return JSONResponse(
            status_code=500, content={"error": "Failed to create job posting"}
        )

    job_id = result.data[0]["id"]
    try:
        await store_embedding_for_job(job_id)
    except Exception:
        pass

    return JSONResponse(content=result.data[0])


@router.get("/api/jobs")
async def list_jobs(request: Request):
    """
    List job postings.
    - Default (no ?all): active jobs, public summary fields.
    - ?all=true: includes inactive + full editable fields (for recruiter dashboard).
    """
    show_all = request.query_params.get("all", "false").lower() == "true"
    supabase = get_supabase_admin()

    if show_all:
        # Full fields needed for the edit form
        query = supabase.table("job_postings").select(
            "id, title, company, description, requirements, skills_required, "
            "experience_level, is_active, created_at, created_by, interview_config, system_prompt"
        ).order("created_at", desc=True)
    else:
        # Public: active only, summary fields
        query = (
            supabase.table("job_postings")
            .select(
                "id, title, company, experience_level, skills_required, "
                "is_active, created_at, interview_config"
            )
            .eq("is_active", True)
            .order("created_at", desc=True)
        )

    result = query.execute()
    return JSONResponse(content=result.data or [])


@router.get("/api/jobs/{job_id}")
async def get_job(job_id: str):
    """Get a single job posting by ID (public)."""
    supabase = get_supabase_admin()
    result = (
        supabase.table("job_postings")
        .select("*")
        .eq("id", job_id)
        .single()
        .execute()
    )
    if not result.data:
        return JSONResponse(status_code=404, content={"error": "Job not found"})
    return JSONResponse(content=result.data)


@router.put("/api/jobs/{job_id}")
async def update_job(job_id: str, request: Request):
    """Update a job posting. Requires recruiter/admin JWT + ownership."""
    current_user = await _require_recruiter(request)
    body = await request.json()

    supabase = get_supabase_admin()

    # Verify ownership (admin may edit any job)
    if current_user["role"] != "admin":
        existing = (
            supabase.table("job_postings")
            .select("created_by")
            .eq("id", job_id)
            .single()
            .execute()
        )
        if not existing.data:
            return JSONResponse(status_code=404, content={"error": "Job not found"})
        if existing.data.get("created_by") != current_user["id"]:
            raise HTTPException(
                status_code=403, detail="You can only edit your own job postings"
            )

    allowed_fields = {
        "title", "company", "description", "requirements",
        "skills_required", "experience_level", "system_prompt",
        "interview_config", "is_active",
    }
    update_data = {k: v for k, v in body.items() if k in allowed_fields}

    if not update_data:
        return JSONResponse(
            status_code=400, content={"error": "No valid fields to update"}
        )

    result = (
        supabase.table("job_postings")
        .update(update_data)
        .eq("id", job_id)
        .execute()
    )
    if not result.data:
        return JSONResponse(status_code=404, content={"error": "Job not found"})

    if any(f in update_data for f in ["title", "description", "skills_required", "requirements"]):
        try:
            await store_embedding_for_job(job_id)
        except Exception:
            pass

    return JSONResponse(content=result.data[0])


@router.delete("/api/jobs/{job_id}")
async def deactivate_job(job_id: str, request: Request):
    """Soft-delete (deactivate) a job posting. Requires recruiter/admin JWT + ownership."""
    current_user = await _require_recruiter(request)
    supabase = get_supabase_admin()

    if current_user["role"] != "admin":
        existing = (
            supabase.table("job_postings")
            .select("created_by")
            .eq("id", job_id)
            .single()
            .execute()
        )
        if not existing.data:
            return JSONResponse(status_code=404, content={"error": "Job not found"})
        if existing.data.get("created_by") != current_user["id"]:
            raise HTTPException(
                status_code=403, detail="You can only deactivate your own job postings"
            )

    result = (
        supabase.table("job_postings")
        .update({"is_active": False})
        .eq("id", job_id)
        .execute()
    )
    if not result.data:
        return JSONResponse(status_code=404, content={"error": "Job not found"})
    return JSONResponse(content={"message": "Job deactivated", "id": job_id})
