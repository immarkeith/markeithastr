-- Independent health-check receipts; no market or research data is modified.
CREATE TABLE public.system_self_checks (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 checked_at timestamptz NOT NULL DEFAULT now(),
 ok boolean NOT NULL,
 issues jsonb NOT NULL CHECK (jsonb_typeof(issues) = 'array'),
 repairs jsonb NOT NULL CHECK (jsonb_typeof(repairs) = 'array'),
 note text NOT NULL,
 CHECK (ok = (jsonb_array_length(issues) = 0))
);
CREATE INDEX system_self_checks_time_idx ON public.system_self_checks (checked_at DESC);
ALTER TABLE public.system_self_checks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.system_self_checks FROM anon, authenticated;
GRANT SELECT, INSERT ON public.system_self_checks TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.system_self_checks_id_seq TO service_role;
