CREATE TABLE public.research_queue_states (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), provider text NOT NULL, as_of date NOT NULL, state jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX research_queue_states_latest ON public.research_queue_states(provider, created_at DESC, id DESC);
REVOKE ALL ON public.research_queue_states FROM anon, authenticated;
GRANT SELECT, INSERT ON public.research_queue_states TO service_role;
ALTER TABLE public.research_queue_states ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER research_queue_state_immutable BEFORE UPDATE OR DELETE ON public.research_queue_states FOR EACH ROW EXECUTE FUNCTION public.news_evidence_immutable();