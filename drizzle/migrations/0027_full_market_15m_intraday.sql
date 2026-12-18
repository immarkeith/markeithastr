CREATE TABLE public.intraday_bars_15m (
  ticker text NOT NULL,
  bar_time timestamptz NOT NULL,
  open numeric NOT NULL,
  high numeric NOT NULL,
  low numeric NOT NULL,
  close numeric NOT NULL,
  volume bigint NOT NULL,
  source text NOT NULL DEFAULT 'alpaca_iex',
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (ticker, bar_time)
);
GRANT ALL ON public.intraday_bars_15m TO service_role;
ALTER TABLE public.intraday_bars_15m ENABLE ROW LEVEL SECURITY;
CREATE INDEX intraday_bars_15m_retention_idx ON public.intraday_bars_15m (bar_time);
COMMENT ON TABLE public.intraday_bars_15m IS 'Fifteen-minute IEX bars for the deduplicated researcher retention list; 90 days, then whole hours become intraday_bars_1h.';

CREATE TABLE public.intraday_universe (
  ticker text PRIMARY KEY,
  as_of date NOT NULL,
  baseline jsonb NOT NULL DEFAULT '{}'::jsonb,
  retained boolean NOT NULL DEFAULT false,
  automatic boolean NOT NULL DEFAULT false,
  reasons text[] NOT NULL DEFAULT '{}',
  first_qualified date,
  last_qualified date,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.intraday_universe TO service_role;
ALTER TABLE public.intraday_universe ENABLE ROW LEVEL SECURITY;
CREATE INDEX intraday_universe_retained_idx ON public.intraday_universe (retained) WHERE retained;
COMMENT ON TABLE public.intraday_universe IS 'Whole-market screening baselines and the deduplicated fifteen-minute retention list; service-only.';
COMMENT ON TABLE public.intraday_bars_5m IS 'Legacy five-minute IEX bars collected before the fifteen-minute schedule; aged into intraday_bars_1h at 90 days.';

CREATE OR REPLACE FUNCTION public.intraday_storage_report()
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'database_bytes', pg_database_size(current_database()),
    'bars_15m_bytes', pg_total_relation_size('public.intraday_bars_15m'),
    'bars_5m_bytes', pg_total_relation_size('public.intraday_bars_5m'),
    'bars_1h_bytes', pg_total_relation_size('public.intraday_bars_1h'))
$$;
REVOKE ALL ON FUNCTION public.intraday_storage_report() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.intraday_storage_report() TO service_role;