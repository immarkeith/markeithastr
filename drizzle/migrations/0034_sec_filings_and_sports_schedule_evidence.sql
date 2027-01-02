CREATE TABLE public.sec_filings (
  accession_number text NOT NULL,
  cik text NOT NULL,
  tickers text[] NOT NULL DEFAULT '{}',
  company text NOT NULL,
  form text NOT NULL CHECK (form IN ('8-K','10-Q','10-K','8-K/A','10-Q/A','10-K/A')),
  filing_date date NOT NULL,
  accepted_at timestamptz,
  report_date date,
  items text NOT NULL DEFAULT '',
  document_url text,
  index_url text NOT NULL,
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (accession_number, cik)
);
CREATE INDEX sec_filings_company ON public.sec_filings(cik, filing_date DESC);
CREATE INDEX sec_filings_tickers ON public.sec_filings USING gin(tickers);
CREATE INDEX sec_filings_date ON public.sec_filings(filing_date DESC, accession_number);
CREATE TABLE public.sports_schedule_evidence (
  record_key text PRIMARY KEY,
  source text NOT NULL,
  event_id text NOT NULL,
  league_id text NOT NULL,
  league text NOT NULL,
  name text NOT NULL,
  event_date date NOT NULL,
  starts_at timestamptz,
  status text NOT NULL CHECK (status IN ('scheduled','final','postponed','cancelled')),
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  first_seen_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sports_schedule_evidence_event ON public.sports_schedule_evidence(event_id, first_seen_at DESC);
CREATE INDEX sports_schedule_evidence_date ON public.sports_schedule_evidence(event_date, league_id);
REVOKE ALL ON public.sec_filings, public.sports_schedule_evidence FROM anon, authenticated;
GRANT SELECT, INSERT ON public.sec_filings, public.sports_schedule_evidence TO service_role;
ALTER TABLE public.sec_filings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sports_schedule_evidence ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER sec_filings_immutable BEFORE UPDATE OR DELETE ON public.sec_filings FOR EACH ROW EXECUTE FUNCTION public.news_evidence_immutable();
CREATE TRIGGER sports_schedule_evidence_immutable BEFORE UPDATE OR DELETE ON public.sports_schedule_evidence FOR EACH ROW EXECUTE FUNCTION public.news_evidence_immutable();