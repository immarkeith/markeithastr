CREATE TABLE public.intraday_qualifications (
  session_date date NOT NULL,
  ticker text NOT NULL,
  qualified_at timestamptz NOT NULL,
  reasons text[] NOT NULL DEFAULT '{}',
  PRIMARY KEY (session_date, ticker)
);
GRANT ALL ON public.intraday_qualifications TO service_role;
ALTER TABLE public.intraday_qualifications ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.intraday_qualifications IS 'First time each stock qualified for fifteen-minute monitoring on a session. Earlier same-day bars may be stored, but the qualification time is never moved back. Service-only.';

CREATE TABLE public.intraday_archives (
  id text PRIMARY KEY,
  month text NOT NULL CHECK (month ~ '^\d{4}-\d{2}$'),
  first_session date NOT NULL,
  last_session date NOT NULL,
  sessions jsonb NOT NULL,
  drive_file_id text NOT NULL,
  file_name text NOT NULL,
  zip_sha256 text NOT NULL CHECK (zip_sha256 ~ '^[a-f0-9]{64}$'),
  csv_sha256 text NOT NULL CHECK (csv_sha256 ~ '^[a-f0-9]{64}$'),
  row_count bigint NOT NULL CHECK (row_count > 0),
  ticker_count integer NOT NULL CHECK (ticker_count > 0),
  first_bar_time timestamptz NOT NULL,
  last_bar_time timestamptz NOT NULL,
  qualification_count integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'verified' CHECK (status IN ('verified','pruned','superseded')),
  verified_at timestamptz NOT NULL,
  pruned_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (first_session <= last_session)
);
CREATE INDEX intraday_archives_month_idx ON public.intraday_archives (month, first_session);
GRANT ALL ON public.intraday_archives TO service_role;
ALTER TABLE public.intraday_archives ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.intraday_archives IS 'Index of verified fifteen-minute Drive archives, organised by month. Database rows are removed only for verified archives older than the 30-day working window. Service-only.';

CREATE OR REPLACE FUNCTION public.intraday_session_counts()
RETURNS TABLE(session_date date, bar_count bigint)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT (bar_time AT TIME ZONE 'America/New_York')::date, count(*)
  FROM public.intraday_bars_15m GROUP BY 1 ORDER BY 1
$$;
REVOKE ALL ON FUNCTION public.intraday_session_counts() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.intraday_session_counts() TO service_role;

ALTER TABLE public.collection_attempts DROP CONSTRAINT collection_attempts_source_check;
ALTER TABLE public.collection_attempts ADD CONSTRAINT collection_attempts_source_check CHECK (source IN ('intraday','audit','daily','archive'));
COMMENT ON TABLE public.intraday_bars_15m IS 'Fifteen-minute IEX bars for the deduplicated researcher retention list; a 30-day working window, older sessions live in verified Drive archives.';