# ◇ SignalRank

**AI-Native Technical Assessment Platform**

An AI interviewer powered by Google Gemini that conducts adaptive technical interviews, scores candidates on per-skill metrics, and *learns* from your hiring decisions to get smarter over time.

---

## ✦ Architecture

```
signalrank/
├── client/                     # React Frontend (Vite + Tailwind CSS v4)
│   ├── src/
│   │   ├── components/         # ChatAgent, ScoreChart, Navbar, ResumeUpload, CandidateCard
│   │   ├── hooks/              # useSupabase (auth), useInterview (SSE streaming)
│   │   ├── lib/                # Supabase client singleton
│   │   └── pages/              # Landing, InterviewRoom, HireDashboard
│   ├── index.html
│   └── vite.config.js
├── api/                        # Python Backend (Vercel Serverless Functions)
│   ├── interview_loop.py       # The "Agent" — SSE streaming interview with RAG
│   ├── score_interview.py      # Post-interview scoring via Gemini structured output
│   ├── learn_model.py          # Learning engine — analyzes hiring outcomes
│   ├── vet_resume.py           # Resume auditor — extracts structured data
│   └── utils/
│       ├── supabase_client.py  # Supabase admin/anon client factory
│       ├── gemini_client.py    # Gemini text/stream/structured/embedding helpers
│       └── rag.py              # RAG: pgvector search, context building, embedding storage
├── supabase/
│   ├── schema.sql              # 5 tables: profiles, job_postings, assessments, messages, hiring_outcome
│   └── migrations/
│       └── 001_enable_pgvector.sql  # Vector extension, HNSW indexes, match functions
├── vercel.json                 # Deployment routing
├── .env.example                # Required environment variables
└── README.md
```

## ✦ Core Features

| Feature | How It Works |
|---------|-------------|
| **AI Interviewer** | Gemini 3 Flash conducts adaptive interviews via SSE streaming |
| **RAG Context** | pgvector similarity search injects job context + candidate history |
| **JSONB Scores** | Per-skill scores (1-100) stored as structured JSONB in PostgreSQL |
| **Learning Loop** | Analyzes `hiring_outcome` table to dynamically tune interview prompts |
| **Resume Audit** | Extracts skills, experience, and quality scores from resume text |
| **Zero-Cost** | 100% serverless: Vercel Functions + Supabase free tier |

## ✦ Quick Start

### Prerequisites

- [Node.js](https://nodejs.org/) 18+
- [Python](https://python.org/) 3.11+
- [Supabase](https://supabase.com/) account (free tier works)
- [Google AI Studio](https://aistudio.google.com/) API key

### 1. Clone & Install

```bash
# Install frontend dependencies
cd client
npm install

# Install backend dependencies
cd ../api
pip install -r requirements.txt
```

### 2. Configure Environment

```bash
# Copy the template
cp .env.example .env

# Fill in your keys:
# - SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY
# - VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY
# - GEMINI_API_KEY
```

### 3. Setup Database

1. Go to your Supabase project → SQL Editor
2. Run `supabase/schema.sql` (creates tables + RLS policies)
3. Run `supabase/migrations/001_enable_pgvector.sql` (enables vectors + indexes)
4. Enable Google Auth in Authentication → Providers → Google
5. Enable Realtime on the `assessments` table (Database → Replication)

### 4. Create a Test Job Posting

In Supabase SQL Editor:

```sql
INSERT INTO public.job_postings (title, company, description, skills_required, requirements, experience_level, system_prompt)
VALUES (
  'Senior Frontend Engineer',
  'SignalRank',
  'We are looking for an experienced frontend engineer to build our next-generation assessment platform.',
  ARRAY['React', 'TypeScript', 'CSS', 'System Design', 'Testing'],
  ARRAY['5+ years of frontend experience', 'Experience with React 18+', 'Strong CSS skills'],
  'senior',
  'Focus on practical coding scenarios and system design questions. Test for React hooks expertise and CSS layout knowledge.'
);
```

### 5. Run Locally

```bash
# Terminal 1: Frontend
cd client
npm run dev

# Terminal 2: Backend (optional — for local API testing)
cd api
uvicorn interview_loop:app --reload --port 8000
```

Visit `http://localhost:5173`

## ✦ Deployment (Vercel)

```bash
# Install Vercel CLI
npm i -g vercel

# Deploy
vercel

# Set environment variables in Vercel dashboard
# Project Settings → Environment Variables
```

## ✦ How the Learning Loop Works

```
┌──────────────┐     ┌──────────────┐     ┌──────────────┐
│  Interview   │────▶│   Scoring    │────▶│  Hire/Reject  │
│  (Gemini AI) │     │  (Gemini AI) │     │  (Recruiter)  │
└──────────────┘     └──────────────┘     └──────┬───────┘
       ▲                                         │
       │              ┌──────────────┐            │
       └──────────────│   Learning   │◀───────────┘
         Dynamic      │   Engine     │  Writes to
         Prompt       │ (learn_model)│  hiring_outcome
                      └──────────────┘
```

1. **Interview** → AI conducts adaptive technical interview
2. **Score** → AI generates per-skill JSONB scores from transcript
3. **Decision** → Recruiter marks hire/reject → stored in `hiring_outcome`
4. **Learn** → `learn_model.py` analyzes all hired candidates' scores
5. **Inject** → Next interview gets a dynamic prompt: *"Focus on Python (avg 88), System Design (avg 79)..."*

## ✦ API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/interview/start` | Start new interview session |
| POST | `/api/interview/message` | Send message, get SSE stream response |
| POST | `/api/interview/end` | End interview, trigger scoring |
| POST | `/api/score` | Score a completed interview |
| POST | `/api/vet-resume` | Analyze resume text |
| POST | `/api/learn/refresh` | Re-analyze hiring data |
| GET | `/api/learn/weights` | Get current learning weights |

## ✦ Tech Stack

- **Frontend**: React 19, Vite 6, Tailwind CSS v4, React Router
- **Backend**: FastAPI (Python), Vercel Serverless Functions
- **Database**: Supabase (PostgreSQL + pgvector + Auth + Realtime)
- **AI**: Google Gemini 3 Flash (text generation, streaming, structured output, embeddings)
- **Deployment**: Vercel (zero-cost serverless)

---

Built with ◇ SignalRank
