CREATE UNIQUE INDEX IF NOT EXISTS idx_roadmap_tool_suggestions_name_ci
  ON public.roadmap_tool_suggestions (lower(btrim(tool_name)));