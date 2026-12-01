CREATE OR REPLACE FUNCTION public.market_data_baseline()
RETURNS TABLE (row_count bigint, ticker_count bigint, first_date date, last_date date)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
SET statement_timeout = '60s'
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
SET statement_timeout = '60s'
AS $$
  SELECT d.ticker, MIN(d.bar_date), MAX(d.bar_date)
  FROM public.daily_bars AS d
  GROUP BY d.ticker
  ORDER BY d.ticker;
$$;

REVOKE ALL ON FUNCTION public.market_data_ticker_ranges() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.market_data_ticker_ranges() TO service_role;