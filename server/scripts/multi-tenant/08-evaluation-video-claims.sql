CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.evaluation_video_claims (
  institution_id UUID NOT NULL REFERENCES public.institutions(id) ON DELETE CASCADE,
  phase_key TEXT NOT NULL,
  youtube_video_id TEXT NOT NULL CHECK (youtube_video_id ~ '^[A-Za-z0-9_-]{11}$'),
  attempt_id UUID NOT NULL,
  user_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('reserved', 'completed')),
  evaluation_id TEXT,
  evaluation_type TEXT,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (institution_id, phase_key, youtube_video_id)
);

CREATE INDEX IF NOT EXISTS idx_evaluation_video_claims_attempt
  ON public.evaluation_video_claims (institution_id, attempt_id, user_id);

DO $$
DECLARE
  legacy_table TEXT;
  legacy_type TEXT;
  source RECORD;
BEGIN
  FOR source IN
    SELECT * FROM (VALUES
      ('tbl_ailabs_ytfeedback_concept_evaluations', 'concept'),
      ('tbl_ailabs_ytfeedback_project_evaluation', 'project')
    ) AS legacy_sources(table_name, evaluation_type)
  LOOP
    legacy_table := source.table_name;
    legacy_type := source.evaluation_type;

    IF to_regclass(format('public.%I', legacy_table)) IS NOT NULL
       AND EXISTS (
         SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = legacy_table AND column_name = 'institution_id'
       )
       AND EXISTS (
         SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = legacy_table AND column_name = 'phase_id'
       ) THEN
      EXECUTE format($backfill$
        INSERT INTO public.evaluation_video_claims (
          institution_id, phase_key, youtube_video_id, attempt_id, user_id, status,
          evaluation_id, evaluation_type, created_at, updated_at
        )
        SELECT e.institution_id,
               'phase:' || e.phase_id::text,
               parsed.youtube_video_id,
               gen_random_uuid(),
               'historical',
               'completed',
               e.id::text,
               %L,
               COALESCE(e.created_at, NOW()),
               COALESCE(e.created_at, NOW())
          FROM %I e
          CROSS JOIN LATERAL (
            SELECT COALESCE(
              substring(e.video_url FROM '[?&]v=([A-Za-z0-9_-]{11})'),
              substring(e.video_url FROM 'youtu[.]be/([A-Za-z0-9_-]{11})'),
              substring(e.video_url FROM '(?:youtube[.]com|youtube-nocookie[.]com)/(?:shorts|embed|live|v)/([A-Za-z0-9_-]{11})')
            ) AS youtube_video_id
          ) parsed
         WHERE e.institution_id IS NOT NULL
           AND e.phase_id IS NOT NULL
           AND parsed.youtube_video_id IS NOT NULL
        ON CONFLICT (institution_id, phase_key, youtube_video_id) DO NOTHING
      $backfill$, legacy_type, legacy_table);
    END IF;
  END LOOP;
END $$;