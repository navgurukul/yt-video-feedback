CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.learner_roadmaps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  institution_id UUID REFERENCES public.institutions(id) ON DELETE SET NULL,
  target_role TEXT NOT NULL,
  learner_context JSONB NOT NULL DEFAULT '{}'::jsonb,
  generated_roadmap JSONB NOT NULL,
  current_roadmap JSONB NOT NULL,
  generation_version INTEGER NOT NULL DEFAULT 1,
  change_history JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_learner_roadmaps_user_updated
  ON public.learner_roadmaps (user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS public.roadmap_milestone_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  roadmap_id UUID NOT NULL REFERENCES public.learner_roadmaps(id) ON DELETE CASCADE,
  milestone_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'not_started'
    CHECK (status IN ('not_started', 'in_progress', 'skipped', 'pending_review', 'passed', 'needs_work')),
  skip_reason TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (roadmap_id, milestone_id)
);

CREATE TABLE IF NOT EXISTS public.roadmap_activity_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  roadmap_id UUID NOT NULL REFERENCES public.learner_roadmaps(id) ON DELETE CASCADE,
  milestone_id TEXT NOT NULL,
  activity_id TEXT NOT NULL,
  user_id UUID NOT NULL,
  attempt_number INTEGER NOT NULL CHECK (attempt_number > 0),
  status TEXT NOT NULL DEFAULT 'pending_review'
    CHECK (status IN ('pending_review', 'passed', 'needs_work')),
  score INTEGER CHECK (score >= 0 AND score <= 100),
  evidence_text TEXT NOT NULL,
  evidence_url TEXT,
  assessor_feedback TEXT,
  assessed_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  assessed_at TIMESTAMPTZ,
  UNIQUE (roadmap_id, milestone_id, activity_id, attempt_number)
);

CREATE INDEX IF NOT EXISTS idx_roadmap_attempts_owner
  ON public.roadmap_activity_attempts (user_id, roadmap_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.roadmap_attempt_evaluations (
  attempt_id UUID PRIMARY KEY REFERENCES public.roadmap_activity_attempts(id) ON DELETE CASCADE,
  evaluation_type TEXT NOT NULL CHECK (evaluation_type IN ('concept', 'project', 'custom')),
  concept_evaluation_id INTEGER UNIQUE REFERENCES public.tbl_ailabs_ytfeedback_concept_evaluations(id) ON DELETE CASCADE,
  project_evaluation_id INTEGER UNIQUE REFERENCES public.tbl_ailabs_ytfeedback_project_evaluation(id) ON DELETE CASCADE,
  custom_evaluation_id INTEGER UNIQUE REFERENCES public.tbl_ailabs_ytfeedback_custom_evaluations(id) ON DELETE CASCADE,
  linked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (
    (evaluation_type = 'concept' AND concept_evaluation_id IS NOT NULL AND project_evaluation_id IS NULL AND custom_evaluation_id IS NULL) OR
    (evaluation_type = 'project' AND project_evaluation_id IS NOT NULL AND concept_evaluation_id IS NULL AND custom_evaluation_id IS NULL) OR
    (evaluation_type = 'custom' AND custom_evaluation_id IS NOT NULL AND concept_evaluation_id IS NULL AND project_evaluation_id IS NULL)
  )
);

CREATE TABLE IF NOT EXISTS public.roadmap_generation_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_roadmap_generation_events_user_created
  ON public.roadmap_generation_events (user_id, created_at DESC);

ALTER TABLE public.learner_roadmaps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roadmap_milestone_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roadmap_activity_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roadmap_attempt_evaluations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roadmap_generation_events ENABLE ROW LEVEL SECURITY;
DO $$
DECLARE role_name TEXT;
BEGIN
  FOREACH role_name IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = role_name) THEN
      EXECUTE format('REVOKE ALL ON TABLE public.learner_roadmaps FROM %I', role_name);
      EXECUTE format('REVOKE ALL ON TABLE public.roadmap_milestone_progress FROM %I', role_name);
      EXECUTE format('REVOKE ALL ON TABLE public.roadmap_activity_attempts FROM %I', role_name);
      EXECUTE format('REVOKE ALL ON TABLE public.roadmap_attempt_evaluations FROM %I', role_name);
      EXECUTE format('REVOKE ALL ON TABLE public.roadmap_generation_events FROM %I', role_name);
    END IF;
  END LOOP;
END $$;