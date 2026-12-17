CREATE TABLE IF NOT EXISTS public.platform_integrations (
  integration_key TEXT PRIMARY KEY,
  base_url TEXT NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  auth_type TEXT NOT NULL DEFAULT 'bearer'
    CHECK (auth_type IN ('bearer', 'api_key_header', 'none')),
  auth_header_name TEXT NOT NULL DEFAULT 'Authorization',
  model_name TEXT,
  secret_encrypted TEXT,
  updated_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.platform_integrations ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON TABLE public.platform_integrations FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON TABLE public.platform_integrations FROM authenticated';
  END IF;
END $$;

COMMENT ON TABLE public.platform_integrations IS
  'Platform-wide external API configurations. Secrets are encrypted by the application before storage.';