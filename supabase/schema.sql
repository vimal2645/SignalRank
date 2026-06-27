-- ============================================================
-- SignalRank — Core Database Schema
-- ============================================================
-- Run this in your Supabase SQL Editor to create all tables.
-- Requires: pgvector extension (see migrations/001_enable_pgvector.sql)
-- ============================================================

-- ────────────────────────────────────────────────────────────
-- 1. PROFILES — Synced from Supabase Auth
-- ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT UNIQUE NOT NULL,
    full_name TEXT,
    avatar_url TEXT,
    role TEXT NOT NULL DEFAULT 'candidate' CHECK (role IN ('candidate', 'recruiter', 'admin')),
    company TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.profiles IS 'User profiles synced from Supabase Auth. Role determines access level.';

-- Auto-create profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.profiles (id, email, full_name, avatar_url)
    VALUES (
        NEW.id,
        NEW.email,
        COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', ''),
        COALESCE(NEW.raw_user_meta_data->>'avatar_url', NEW.raw_user_meta_data->>'picture', '')
    );
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_new_user();

-- ────────────────────────────────────────────────────────────
-- 2. JOB_POSTINGS — Jobs with vector embeddings for RAG
-- ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.job_postings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    company TEXT NOT NULL,
    description TEXT NOT NULL,
    requirements TEXT[] DEFAULT '{}',
    skills_required TEXT[] DEFAULT '{}',
    experience_level TEXT DEFAULT 'mid' CHECK (experience_level IN ('intern', 'junior', 'mid', 'senior', 'lead', 'principal')),
    system_prompt TEXT,              -- Custom AI interviewer personality for this job
    interview_config JSONB DEFAULT '{
        "max_questions": 10,
        "focus_areas": [],
        "difficulty": "adaptive"
    }'::jsonb,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.job_postings IS 'Job listings with custom AI interview configuration. Embedding column added by migration.';

-- ────────────────────────────────────────────────────────────
-- 3. ASSESSMENTS — Interview sessions with JSONB skill scores
-- ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.assessments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    candidate_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    job_id UUID NOT NULL REFERENCES public.job_postings(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'scored', 'reviewed')),
    
    -- Scoring (populated after interview ends)
    skill_scores JSONB DEFAULT '{}'::jsonb,     -- e.g. {"python": 85, "system_design": 72, "communication": 90}
    total_score INTEGER CHECK (total_score >= 0 AND total_score <= 100),
    ai_summary TEXT,                             -- Gemini-generated summary of candidate performance
    strengths TEXT[],
    weaknesses TEXT[],
    
    -- Interview metadata
    question_count INTEGER DEFAULT 0,
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    duration_seconds INTEGER,
    
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.assessments IS 'Interview sessions. skill_scores is JSONB storing per-skill ratings (1-100).';

-- Index for fast lookup by candidate and job
CREATE INDEX IF NOT EXISTS idx_assessments_candidate ON public.assessments(candidate_id);
CREATE INDEX IF NOT EXISTS idx_assessments_job ON public.assessments(job_id);
CREATE INDEX IF NOT EXISTS idx_assessments_status ON public.assessments(status);

-- ────────────────────────────────────────────────────────────
-- 4. MESSAGES — Individual chat messages (full transcript)
-- ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    assessment_id UUID NOT NULL REFERENCES public.assessments(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('system', 'user', 'assistant')),
    content TEXT NOT NULL,
    metadata JSONB DEFAULT '{}'::jsonb,    -- Extra data: token count, latency, etc.
    sequence_number INTEGER NOT NULL,       -- Order within the interview
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.messages IS 'Individual interview messages. Together they form the full transcript for an assessment.';

CREATE INDEX IF NOT EXISTS idx_messages_assessment ON public.messages(assessment_id, sequence_number);

-- ────────────────────────────────────────────────────────────
-- 5. HIRING_OUTCOME — Recruiter decisions (feeds the learning loop)
-- ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.hiring_outcome (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    assessment_id UUID NOT NULL UNIQUE REFERENCES public.assessments(id) ON DELETE CASCADE,
    decided_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    hired BOOLEAN NOT NULL,
    decision_notes TEXT,
    salary_offered NUMERIC,
    offer_date DATE,
    start_date DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.hiring_outcome IS 'Recruiter hire/reject decisions. The learning engine reads hired=true records to adjust the AI interviewer.';

CREATE INDEX IF NOT EXISTS idx_hiring_outcome_hired ON public.hiring_outcome(hired);

-- ────────────────────────────────────────────────────────────
-- ROW LEVEL SECURITY (RLS)
-- ────────────────────────────────────────────────────────────

-- Enable RLS on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_postings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hiring_outcome ENABLE ROW LEVEL SECURITY;

-- Profiles: users can read all profiles, update only their own
CREATE POLICY "profiles_select_all" ON public.profiles FOR SELECT USING (true);
CREATE POLICY "profiles_update_own" ON public.profiles FOR UPDATE USING (auth.uid() = id);

-- Job Postings: anyone can read active jobs, recruiters/admins can insert/update
CREATE POLICY "jobs_select_active" ON public.job_postings FOR SELECT USING (true);
CREATE POLICY "jobs_insert_recruiter" ON public.job_postings FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role IN ('recruiter', 'admin'))
);
CREATE POLICY "jobs_update_own" ON public.job_postings FOR UPDATE USING (created_by = auth.uid());

-- Assessments: candidates see their own, recruiters see all for their jobs
CREATE POLICY "assessments_select_own" ON public.assessments FOR SELECT USING (
    candidate_id = auth.uid() OR
    EXISTS (SELECT 1 FROM public.job_postings WHERE id = job_id AND created_by = auth.uid()) OR
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
);
CREATE POLICY "assessments_insert_candidate" ON public.assessments FOR INSERT WITH CHECK (
    candidate_id = auth.uid()
);
CREATE POLICY "assessments_update" ON public.assessments FOR UPDATE USING (
    candidate_id = auth.uid() OR
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role IN ('recruiter', 'admin'))
);

-- Messages: same access as their parent assessment
CREATE POLICY "messages_select" ON public.messages FOR SELECT USING (
    EXISTS (
        SELECT 1 FROM public.assessments a
        WHERE a.id = assessment_id AND (
            a.candidate_id = auth.uid() OR
            EXISTS (SELECT 1 FROM public.job_postings j WHERE j.id = a.job_id AND j.created_by = auth.uid()) OR
            EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
        )
    )
);
CREATE POLICY "messages_insert" ON public.messages FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM public.assessments WHERE id = assessment_id AND candidate_id = auth.uid())
);

-- Hiring Outcome: only recruiters/admins can read/write
CREATE POLICY "hiring_select_recruiter" ON public.hiring_outcome FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role IN ('recruiter', 'admin'))
);
CREATE POLICY "hiring_insert_recruiter" ON public.hiring_outcome FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role IN ('recruiter', 'admin'))
);
CREATE POLICY "hiring_update_recruiter" ON public.hiring_outcome FOR UPDATE USING (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role IN ('recruiter', 'admin'))
);

-- ────────────────────────────────────────────────────────────
-- UPDATED_AT TRIGGER (auto-update timestamps)
-- ────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.job_postings
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.assessments
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
