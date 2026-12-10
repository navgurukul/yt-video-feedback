CREATE TABLE IF NOT EXISTS public.verified_evaluation_receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  institution_id UUID REFERENCES public.institutions(id) ON DELETE SET NULL,
  evaluation_kind TEXT NOT NULL CHECK (evaluation_kind IN ('accuracy', 'ability_to_explain', 'project', 'custom')),
  video_assignment_id UUID,
  video_url TEXT NOT NULL,
  result JSONB NOT NULL,
  model_name TEXT,
  config_snapshot JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT NOW() + INTERVAL '24 hours',
  attached_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_verified_evaluation_receipts_owner
  ON public.verified_evaluation_receipts (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.roadmap_attempt_verified_receipts (
  attempt_id UUID NOT NULL REFERENCES public.roadmap_activity_attempts(id) ON DELETE CASCADE,
  receipt_id UUID NOT NULL UNIQUE REFERENCES public.verified_evaluation_receipts(id) ON DELETE CASCADE,
  PRIMARY KEY (attempt_id, receipt_id)
);

ALTER TABLE public.verified_evaluation_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roadmap_attempt_verified_receipts ENABLE ROW LEVEL SECURITY;
DO $$
DECLARE role_name TEXT;
BEGIN
  FOREACH role_name IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = role_name) THEN
      EXECUTE format('REVOKE ALL ON TABLE public.verified_evaluation_receipts FROM %I', role_name);
      EXECUTE format('REVOKE ALL ON TABLE public.roadmap_attempt_verified_receipts FROM %I', role_name);
    END IF;
  END LOOP;
END $$;