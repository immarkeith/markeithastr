import { supabaseAdmin } from "../integrations/supabase/client.server";
import type { DailyBar } from "../market-data/types";

/** Read-only shared-bar access for mathematical research. No ingestion, mutation, or broker methods. */
export class SportsMarketDataReader {
  constructor(private readonly db: typeof supabaseAdmin = supabaseAdmin) {}

  async getBars(tickers: string[], endDate: string): Promise<DailyBar[]> {
    const { openHistory } = await import("../market-data/history");
    return (await openHistory()).getBars(tickers, endDate);
  }

  /** Explicit delta-only access; not a fallback for failed Drive history. */
  async getDatabaseBars(tickers: string[], endDate: string): Promise<DailyBar[]> {
    const output: DailyBar[] = [];
    for (const ticker of [...new Set(tickers)].sort()) {
      const pageSize = 1000;
      for (let from = 0; ; from += pageSize) {
        const { data, error } = await this.db.from("daily_bars")
          .select("ticker,bar_date,open,high,low,close,volume")
          .eq("ticker", ticker).lte("bar_date", endDate)
          .order("bar_date").range(from, from + pageSize - 1);
        if (error) throw new Error(`Could not read Sports market bars: ${error.message}`);
        output.push(...data.map((bar) => ({
          ticker: bar.ticker, bar_date: bar.bar_date,
          open: Number(bar.open), high: Number(bar.high), low: Number(bar.low), close: Number(bar.close), volume: Number(bar.volume),
        })));
        if (data.length < pageSize) break;
      }
    }
    return output;
  }
}
