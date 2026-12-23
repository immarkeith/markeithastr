import { supabaseAdmin } from "../integrations/supabase/client.server.js";
import type { DeltaReader } from "./history.js";
import type { DailyBar } from "./types.js";
import { chunks } from "./gaps.js";
export class SupabaseDailyDeltaReader implements DeltaReader {
  constructor(private readonly db: typeof supabaseAdmin = supabaseAdmin) {}
  async eachBar(endDate: string, visit: (bar: DailyBar) => void, tickers?: string[]): Promise<void> {
    for (const batch of tickers ? chunks([...new Set(tickers)], 100) : [null]) {
      for (let from = 0; ; from += 1000) {
        let query = this.db.from("daily_bars").select("ticker,bar_date,open,high,low,close,volume").lte("bar_date", endDate).order("ticker").order("bar_date");
        if (batch) query = query.in("ticker", batch);
        const { data, error } = await query.range(from, from + 999);
        if (error) throw new Error(`Historical delta read failed: ${error.message}`);
        for (const b of data) visit({ ticker: b.ticker, bar_date: b.bar_date, open: Number(b.open), high: Number(b.high), low: Number(b.low), close: Number(b.close), volume: Number(b.volume) });
        if (data.length < 1000) break;
      }
    }
  }
}
