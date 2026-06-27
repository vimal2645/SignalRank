-- ============================================================
-- Migration 001: Enable pgvector + Create Embedding Infrastructure
-- ============================================================
-- Run this AFTER schema.sql in your Supabase SQL Editor.
-- ============================================================

-- 1. Enable the vector extension
CREATE EXTENSION IF NOT EXISTS vector;

-- ────────────────────────────────────────────────────────────
-- 2. Add embedding columns (768 dimensions for Gemini text-embedding-004)
-- ────────────────────────────────────────────────────────────

-- Job postings: embed the description + requirements for RAG context retrieval
ALTER TABLE public.job_postings
ADD COLUMN IF NOT EXISTS embedding vector(768);

-- Assessments: embed the AI summary for candidate similarity search
ALTER TABLE public.assessments
ADD COLUMN IF NOT EXISTS embedding vector(768);

-- ────────────────────────────────────────────────────────────
-- 3. Create HNSW indexes for fast cosine similarity search
-- ────────────────────────────────────────────────────────────

CREATE INDEX IF NOT EXISTS idx_job_postings_embedding
ON public.job_postings
USING hnsw (embedding vector_cosine_ops);

CREATE INDEX IF NOT EXISTS idx_assessments_embedding
ON public.assessments
USING hnsw (embedding vector_cosine_ops);

-- ────────────────────────────────────────────────────────────
-- 4. RAG Query Functions
-- ────────────────────────────────────────────────────────────

-- Match job context: given a query embedding, find the most relevant job postings
CREATE OR REPLACE FUNCTION public.match_job_context(
    query_embedding vector(768),
    match_threshold FLOAT DEFAULT 0.5,
    match_count INT DEFAULT 5
)
RETURNS TABLE (
    id UUID,
    title TEXT,
    company TEXT,
    description TEXT,
    requirements TEXT[],
    skills_required TEXT[],
    system_prompt TEXT,
    interview_config JSONB,
    similarity FLOAT
)
LANGUAGE plpgsql
AS $$
BEGIN
    RETURN QUERY
    SELECT
        jp.id,
        jp.title,
        jp.company,
        jp.description,
        jp.requirements,
        jp.skills_required,
        jp.system_prompt,
        jp.interview_config,
        1 - (jp.embedding <=> query_embedding) AS similarity
    FROM public.job_postings jp
    WHERE jp.embedding IS NOT NULL
      AND jp.is_active = TRUE
      AND 1 - (jp.embedding <=> query_embedding) > match_threshold
    ORDER BY jp.embedding <=> query_embedding
    LIMIT match_count;
END;
$$;

-- Match candidate history: find similar past assessments for a candidate
CREATE OR REPLACE FUNCTION public.match_candidate_history(
    query_embedding vector(768),
    target_candidate_id UUID DEFAULT NULL,
    match_threshold FLOAT DEFAULT 0.4,
    match_count INT DEFAULT 10
)
RETURNS TABLE (
    id UUID,
    candidate_id UUID,
    job_id UUID,
    skill_scores JSONB,
    total_score INTEGER,
    ai_summary TEXT,
    similarity FLOAT
)
LANGUAGE plpgsql
AS $$
BEGIN
    RETURN QUERY
    SELECT
        a.id,
        a.candidate_id,
        a.job_id,
        a.skill_scores,
        a.total_score,
        a.ai_summary,
        1 - (a.embedding <=> query_embedding) AS similarity
    FROM public.assessments a
    WHERE a.embedding IS NOT NULL
      AND a.status IN ('scored', 'reviewed')
      AND (target_candidate_id IS NULL OR a.candidate_id = target_candidate_id)
      AND 1 - (a.embedding <=> query_embedding) > match_threshold
    ORDER BY a.embedding <=> query_embedding
    LIMIT match_count;
END;
$$;

-- ────────────────────────────────────────────────────────────
-- 5. Helper: Get hiring stats for the learning engine
-- ────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.get_hired_skill_stats()
RETURNS TABLE (
    skill_name TEXT,
    avg_score FLOAT,
    hire_count BIGINT
)
LANGUAGE plpgsql
AS $$
BEGIN
    RETURN QUERY
    SELECT
        key AS skill_name,
        AVG((value)::FLOAT) AS avg_score,
        COUNT(*) AS hire_count
    FROM public.hiring_outcome ho
    JOIN public.assessments a ON a.id = ho.assessment_id
    CROSS JOIN LATERAL jsonb_each_text(a.skill_scores)
    WHERE ho.hired = TRUE
      AND a.skill_scores IS NOT NULL
      AND a.skill_scores != '{}'::jsonb
    GROUP BY key
    ORDER BY avg_score DESC;
END;
$$;
