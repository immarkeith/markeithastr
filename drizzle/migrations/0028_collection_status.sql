CREATE TABLE public.collection_status (
 source text PRIMARY KEY CHECK (source IN ('intraday','daily')),
 completed_at timestamptz NOT NULL,
 session_date date NOT NULL,
 bars_pulled integer CHECK (bars_pulled >= 0),
 bars_qualified integer CHECK (bars_qualified >= 0 AND bars_qualified <= bars_pulled),
 scanned_stocks integer CHECK (scanned_stocks >= 0),
 qualified_stocks integer CHECK (qualified_stocks >= 0),
 sessions jsonb NOT NULL DEFAULT '[]'::jsonb,
 CHECK ((source='intraday' AND bars_pulled IS NOT NULL AND bars_qualified IS NOT NULL) OR source='daily')
);
GRANT SELECT ON public.collection_status TO anon, authenticated;
GRANT ALL ON public.collection_status TO service_role;
ALTER TABLE public.collection_status ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read aggregate collection summaries" ON public.collection_status FOR SELECT TO anon, authenticated USING (true);
COMMENT ON TABLE public.collection_status IS 'Public aggregate telemetry only; trusted collectors update after verified successful writes, never on dry runs or ageing-only jobs.';