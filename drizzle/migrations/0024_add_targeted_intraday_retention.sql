CREATE TABLE public.intraday_bars_5m (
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
GRANT ALL ON public.intraday_bars_5m TO service_role;
ALTER TABLE public.intraday_bars_5m ENABLE ROW LEVEL SECURITY;
CREATE INDEX intraday_bars_5m_retention_idx ON public.intraday_bars_5m (bar_time);

CREATE TABLE public.intraday_bars_1h (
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
GRANT ALL ON public.intraday_bars_1h TO service_role;
ALTER TABLE public.intraday_bars_1h ENABLE ROW LEVEL SECURITY;
CREATE INDEX intraday_bars_1h_retention_idx ON public.intraday_bars_1h (bar_time);

CREATE OR REPLACE FUNCTION public.prune_intraday_bars(p_now timestamptz DEFAULT now())
RETURNS TABLE (five_minute_deleted bigint, hourly_deleted bigint)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  deleted_5m bigint;
  deleted_1h bigint;
BEGIN
  DELETE FROM public.intraday_bars_5m WHERE bar_time < p_now - interval '7 days';
  GET DIAGNOSTICS deleted_5m = ROW_COUNT;
  DELETE FROM public.intraday_bars_1h WHERE bar_time < p_now - interval '30 days';
  GET DIAGNOSTICS deleted_1h = ROW_COUNT;
  RETURN QUERY SELECT deleted_5m, deleted_1h;
END;
$$;
REVOKE ALL ON FUNCTION public.prune_intraday_bars(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prune_intraday_bars(timestamptz) TO service_role;
COMMENT ON TABLE public.intraday_bars_5m IS 'Targeted held-stock IEX bars; rolling 7-day retention; isolated from permanent daily_bars.';
COMMENT ON TABLE public.intraday_bars_1h IS 'Targeted held-stock IEX bars; rolling 30-day retention; isolated from permanent daily_bars.';