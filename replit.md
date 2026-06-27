# SignalRank — AI-Powered Hiring Platform

## Overview
Full-stack AI hiring platform. Candidates upload resumes, get AI-analyzed, practice mock interviews, and attend live AI-conducted technical assessments. Recruiters post jobs, review scored candidates, and make data-driven hire/reject decisions with a self-improving learning engine.

## Tech Stack
- **Frontend**: React 19, Vite 8, Tailwind CSS v4, React Router 7, Supabase JS
- **Backend**: Python FastAPI + Uvicorn (port 8000)
- **AI**: Google Gemini 2.0 Flash (google-genai v1.x SDK) + Groq fallback
- **Database/Auth**: Supabase (PostgreSQL, pgvector, RLS, Google OAuth)

## Project Structure
```
api/              FastAPI backend
  main.py         App entry point — mounts all routers
  interview_loop.py  SSE streaming AI interviewer
  score_interview.py Post-interview Gemini scoring
  learn_model.py  Learning engine (hiring outcome analysis)
  vet_resume.py   Resume parser (pypdf + pdfminer.six + Gemini)
  mock_interview.py  Stateless mock interview endpoint
  jobs.py         Job CRUD with JWT auth
  utils/
    gemini_client.py  Multi-provider AI client (Gemini + Groq)
    rag.py             pgvector similarity search
    supabase_client.py Supabase singleton
client/src/       React frontend
  App.jsx         Router + RequireAuth/RequireRole guards
  pages/
    Home.jsx            Landing page
    Onboarding.jsx      Role selection (candidate/recruiter)
    CandidateDashboard.jsx  Resume parser, prep kit, mock interview
    HireDashboard.jsx   Candidate review + learning engine stats
    HirerDashboard.jsx  Job posting management (CRUD)
    InterviewRoom.jsx   Live AI interview
    PublicProfile.jsx   Public candidate profile view
  components/
    Toast.jsx      Toast notification system (context + hook)
    ChatAgent.jsx  SSE streaming chat UI
    ScoreChart.jsx Radar chart for skill visualization
    CandidateCard.jsx  Candidate summary card
supabase/         SQL schema + pgvector migration
```

## Running Locally
- **Backend**: `uvicorn api.main:app --reload --host 0.0.0.0 --port 8000` (from root)
- **Frontend**: `cd client && npm run dev` (port 5000, proxies /api → 8000)

## Key Design Decisions
- **Role system**: DB `profiles.role` is "candidate" | "recruiter" | "admin". Onboarding writes "recruiter" (not "hirer"). App.jsx guards check `profile.role`.
- **Gemini SDK**: Uses google-genai v1.x — `genai.Client(api_key=...)`, `client.aio.models.*`. NOT the old `genai.GenerativeModel` pattern.
- **PDF parsing**: Three-tier extraction — pypdf layout → pypdf basic → pdfminer.six. Returns best (longest) result.
- **Job auth**: Job CRUD mutation endpoints validate Bearer JWT via `supabase.auth.get_user()` and enforce recruiter/admin role.
- **Provider cascade**: Gemini key 1 → key 2 → key 3 → Groq key 1 → key 2, with quota/model/transient error detection.

## Environment Variables
See `.env.example`. Required:
- `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY`
- `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`
- `GEMINI_API_KEY` (+ optionally `GEMINI_API_KEY_2`, `GEMINI_API_KEY_3`)
- `GROQ_API_KEY_1` (optional fallback)

## User Preferences
- Keep the dark 3D design system (index.css CSS variables) consistent across all new pages.
- Inline styles preferred over new CSS classes for one-off layouts.
- Use the existing `btn`, `btn-primary`, `btn-ghost`, `btn-sm`, `btn-danger`, `form-input` CSS classes.
