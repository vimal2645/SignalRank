---
name: SignalRank Architecture Decisions
description: Non-obvious implementation choices for the SignalRank AI hiring platform
---

## Role column naming
The DB `profiles` table has a `role` column (not `account_type`). Valid values: `candidate`, `recruiter`, `admin`. Onboarding must write `role: "recruiter"` — NOT `account_type: "hirer"`. App.jsx guards must read `profile.role`.

**Why:** Schema was mismatched against old frontend code causing silent profile save failures.

**How to apply:** Any new page that needs to gate by role uses `profile.role !== "recruiter"` etc.

## Gemini SDK version
`requirements.txt` pins `google-genai==1.14.0` (new SDK). Use `genai.Client(api_key=...)` and `client.aio.models.generate_content(model=..., contents=...)`. Never use old patterns: `genai.configure()`, `genai.GenerativeModel()`, `model.generate_content_async()`.

**Why:** The old and new SDKs have incompatible APIs; mixing them causes AttributeError at runtime.

## PDF extraction pipeline
Three-tier in `api/vet_resume.py`: pypdf layout → pypdf basic → pdfminer.six. Pick the result with the most characters. Minimum 50 chars to proceed; error message directs user to upload text-based PDF.

**Why:** pypdf fails silently on complex/scanned resumes; pdfminer handles layout-heavy CVs better.

## Job CRUD auth pattern
`POST/PUT/DELETE /api/jobs` require `Authorization: Bearer <supabase_jwt>`. Backend validates via `supabase.auth.get_user(token)`, checks `profiles.role` is recruiter/admin, and scopes mutations to `created_by` (admin bypasses owner check). `GET /api/jobs` is public. Frontend calls `supabase.auth.getSession()` to get token before each mutation.

**Why:** Without server-side authz, any caller could create/impersonate/deactivate jobs.

## Default model name
`GEMINI_MODEL` env var must default to `"gemini-2.0-flash"` (not `"gemini-3.5-flash"` which doesn't exist).
