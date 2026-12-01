CREATE TABLE public.market_data_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mode text NOT NULL CHECK (mode IN ('catch-up', 'daily', 'verify')),
  status text NOT NULL CHECK (status IN ('running', 'completed', 'completed_with_gaps', 'failed')),
  requested_start date NOT NULL,
  requested_end date NOT NULL,
  expected_sessions integer NOT NULL DEFAULT 0 CHECK (expected_sessions >= 0),
  tickers_scanned integer NOT NULL DEFAULT 0 CHECK (tickers_scanned >= 0),
  bars_received integer NOT NULL DEFAULT 0 CHECK (bars_received >= 0),
  bars_written integer NOT NULL DEFAULT 0 CHECK (bars_written >= 0),
  gaps_found integer NOT NULL DEFAULT 0 CHECK (gaps_found >= 0),
  verified_no_bar integer NOT NULL DEFAULT 0 CHECK (verified_no_bar >= 0),
  unresolved_gaps integer NOT NULL DEFAULT 0 CHECK (unresolved_gaps >= 0),
  error_count integer NOT NULL DEFAULT 0 CHECK (error_count >= 0),
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);

GRANT ALL ON public.market_data_runs TO service_role;
ALTER TABLE public.market_data_runs ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.market_data_gaps (
  ticker text NOT NULL,
  bar_date date NOT NULL,
  status text NOT NULL CHECK (status IN ('pending', 'resolved', 'verified_no_bar', 'error')),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  first_detected_at timestamptz NOT NULL DEFAULT now(),
  last_attempt_at timestamptz,
  resolved_at timestamptz,
  last_error text,
  PRIMARY KEY (ticker, bar_date)
);

GRANT ALL ON public.market_data_gaps TO service_role;
ALTER TABLE public.market_data_gaps ENABLE ROW LEVEL SECURITY;

CREATE INDEX market_data_gaps_status_date_idx ON public.market_data_gaps (status, bar_date);
CREATE INDEX market_data_runs_started_at_idx ON public.market_data_runs (started_at DESC);

CREATE OR REPLACE FUNCTION public.market_data_baseline()
RETURNS TABLE (row_count bigint, ticker_count bigint, first_date date, last_date date)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COUNT(*), COUNT(DISTINCT ticker), MIN(bar_date), MAX(bar_date)
  FROM public.daily_bars;
$$;

REVOKE ALL ON FUNCTION public.market_data_baseline() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.market_data_baseline() TO service_role;

CREATE OR REPLACE FUNCTION public.market_data_ticker_ranges()
RETURNS TABLE (ticker text, first_date date, last_date date)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT d.ticker, MIN(d.bar_date), MAX(d.bar_date)
  FROM public.daily_bars AS d
  GROUP BY d.ticker
  ORDER BY d.ticker;
$$;

REVOKE ALL ON FUNCTION public.market_data_ticker_ranges() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.market_data_ticker_ranges() TO service_role;