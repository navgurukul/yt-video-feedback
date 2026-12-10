CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.learner_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  profile_name TEXT NOT NULL CHECK (char_length(trim(profile_name)) BETWEEN 1 AND 80),
  relationship TEXT NOT NULL CHECK (relationship IN (
    'self', 'spouse', 'child', 'parent', 'sibling', 'friend', 'relative',
    'team_member', 'community_member', 'other'
  )),
  profile_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, profile_name)
);

CREATE INDEX IF NOT EXISTS idx_learner_profiles_user_updated
  ON public.learner_profiles (user_id, updated_at DESC);

ALTER TABLE public.learner_profiles ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE public.learner_profiles FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE public.learner_profiles FROM authenticated;
  END IF;
END $$;
