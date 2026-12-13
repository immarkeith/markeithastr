CREATE TABLE public.researcher_results (record_key text PRIMARY KEY, schema_version integer NOT NULL DEFAULT 1, payload jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT, INSERT ON public.researcher_results TO service_role;
REVOKE ALL ON public.researcher_results FROM anon, authenticated;
ALTER TABLE public.researcher_results ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER researcher_results_immutable BEFORE UPDATE OR DELETE ON public.researcher_results FOR EACH ROW EXECUTE FUNCTION public.sports_immutable_record();