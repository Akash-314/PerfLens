-- PerfLens authenticates users in Express. Only the API's service role
-- should access these tables. Keep changes local to this application.
-- Also ensures AI configuration/usage tables exist on older 4-table installs.
BEGIN;

CREATE TABLE IF NOT EXISTS public.user_ai_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE UNIQUE,
  mode TEXT NOT NULL DEFAULT 'managed' CHECK (mode IN ('managed', 'byok')),
  provider TEXT NOT NULL DEFAULT 'gemini',
  model TEXT NOT NULL DEFAULT 'gemini-flash-lite-latest',
  encrypted_api_key TEXT DEFAULT NULL,
  base_url TEXT DEFAULT NULL,
  configured_at TIMESTAMPTZ DEFAULT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_ai_configs_user ON public.user_ai_configs(user_id);

CREATE TABLE IF NOT EXISTS public.user_ai_usages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  period TEXT NOT NULL, -- e.g. '2026-09'
  managed_used INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, period)
);

CREATE INDEX IF NOT EXISTS idx_user_ai_usages_user_period ON public.user_ai_usages(user_id, period);

GRANT USAGE ON SCHEMA public TO service_role;
REVOKE ALL ON TABLE
  public.users,
  public.projects,
  public.reports,
  public.saved_comparisons,
  public.user_ai_configs,
  public.user_ai_usages
  FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.users,
  public.projects,
  public.reports,
  public.saved_comparisons,
  public.user_ai_configs,
  public.user_ai_usages
  TO service_role;

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_comparisons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_ai_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_ai_usages ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS idx_reports_owner_history
  ON public.reports(owner_id, created_at DESC, id DESC);

NOTIFY pgrst, 'reload schema';
COMMIT;
