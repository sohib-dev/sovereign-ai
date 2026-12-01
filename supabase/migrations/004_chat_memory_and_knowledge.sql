-- Migration: 004_chat_memory_and_knowledge.sql
-- Creates chat_messages (persistent memory) and knowledge_docs (RAG) tables.
-- Run once in Supabase SQL Editor.

-- ─── chat_messages ───────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.chat_messages (
  id          uuid             DEFAULT gen_random_uuid() PRIMARY KEY,
  user_email  text             NOT NULL,
  role        text             NOT NULL CHECK (role IN ('user','assistant')),
  content     text             NOT NULL,
  created_at  timestamptz      DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_chat_messages_user_email_created
  ON public.chat_messages (user_email, created_at ASC);

ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;

-- Allow service_role full access (server-side API routes)
GRANT USAGE  ON SCHEMA public              TO service_role;
GRANT ALL    ON public.chat_messages       TO service_role;
GRANT SELECT ON public.chat_messages       TO anon, authenticated;

-- ─── knowledge_docs ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.knowledge_docs (
  id          uuid             DEFAULT gen_random_uuid() PRIMARY KEY,
  user_email  text             NOT NULL,
  filename    text             NOT NULL,
  content     text             NOT NULL,
  created_at  timestamptz      DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_knowledge_docs_user_email
  ON public.knowledge_docs (user_email, created_at DESC);

ALTER TABLE public.knowledge_docs ENABLE ROW LEVEL SECURITY;

GRANT USAGE  ON SCHEMA public              TO service_role;
GRANT ALL    ON public.knowledge_docs      TO service_role;
GRANT SELECT ON public.knowledge_docs      TO anon, authenticated;
