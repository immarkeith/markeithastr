CREATE TABLE public.collection_attempts (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 source text NOT NULL CHECK (source IN ('intraday','audit','daily')),
 trigger text NOT NULL DEFAULT 'manual',
 scheduled_for timestamptz,
 started_at timestamptz NOT NULL,
 finished_at timestamptz NOT NULL DEFAULT now(),
 status text NOT NULL CHECK (status IN ('success','failed','skipped')),
 mode text,
 session_date date,
 bars_received integer CHECK (bars_received >= 0),
 bars_saved integer CHECK (bars_saved >= 0),
 failure_reason text CHECK (failure_reason IS NULL OR length(failure_reason) <= 400),
 CHECK (finished_at >= started_at)
);
CREATE INDEX collection_attempts_started_idx ON public.collection_attempts (started_at DESC);
GRANT ALL ON public.collection_attempts TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.collection_attempts_id_seq TO service_role;
ALTER TABLE public.collection_attempts ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.collection_attempts IS 'Private append-only log of every collection attempt (success, failure or skip). A scheduled pull with no row here never started. Service-only: no public policies.';