import { supabaseAdmin } from "../integrations/supabase/client.server.js";
import { chunks } from "./gaps.js";
import type { IntradayRetentionStore } from "./intraday.js";
import type { IntradayBar, IntradayTimeframe } from "./types.js";
const tableFor = (timeframe: IntradayTimeframe) => timeframe === "15Min" ? "intraday_bars_15m" as const : timeframe === "5Min" ? "intraday_bars_5m" as const : "intraday_bars_1h" as const;
const key = (b: IntradayBar) => `${b.ticker}\u0000${new Date(b.bar_time).toISOString()}`;
const same = (a: IntradayBar, b: IntradayBar) => a.open === b.open && a.high === b.high && a.low === b.low && a.close === b.close && a.volume === b.volume;
export class UniversalIntradayStore implements IntradayRetentionStore {
  constructor(private readonly db: typeof supabaseAdmin = supabaseAdmin) {}
  async writeAndVerify(input: IntradayBar[], timeframe: IntradayTimeframe): Promise<number> {
    const unique = new Map<string, IntradayBar>();
    for (const b of input) {
      if (!Number.isFinite(Date.parse(b.bar_time)) || ![b.open, b.high, b.low, b.close, b.volume].every(Number.isFinite) || Math.min(b.open,b.high,b.low,b.close) <= 0 || b.volume < 0) throw new Error("Invalid intraday bar");
      const prior = unique.get(key(b));
      if (prior && !same(prior, b)) throw new Error("Conflicting intraday duplicates");
      unique.set(key(b), b);
    }
    const table = tableFor(timeframe);
    // Read back each bounded batch; all supplied prices must match exactly.
    for (const batch of chunks([...unique.values()], 500)) {
      const { error } = await this.db.from(table).upsert(batch, { onConflict: "ticker,bar_time" });
      if (error) throw new Error(`Intraday write failed: ${error.message}`);
      const tickers = [...new Set(batch.map((b) => b.ticker))], timestamps = batch.map((b) => b.bar_time).sort();
      const found = new Map<string, IntradayBar>();
      for (let from = 0; ; from += 1000) {
        const result = await this.db.from(table).select("ticker,bar_time,open,high,low,close,volume").in("ticker",tickers)
          .gte("bar_time", timestamps[0]!).lte("bar_time",timestamps.at(-1)!).order("ticker").order("bar_time").range(from,from+999);
        if (result.error) throw new Error(`Intraday readback failed: ${result.error.message}`);
        for (const b of result.data) { const bar = { ...b, open:Number(b.open),high:Number(b.high),low:Number(b.low),close:Number(b.close),volume:Number(b.volume) }; found.set(key(bar),bar); }
        if (result.data.length < 1000) break;
      }
      for (const b of batch) { const stored = found.get(key(b)); if (!stored || !same(stored,b)) throw new Error("Intraday readback mismatch"); }
    }
    return unique.size;
  }
  /** Deletes [start, end); only the verified archive cleanup calls this. Returns the deleted count. */
  async deleteRange(timeframe: IntradayTimeframe, start: string | null, end: string, tickers?: string[]): Promise<number> {
    let total = 0;
    for (const batch of tickers ? chunks(tickers, 100) : [null]) {
      let query = this.db.from(tableFor(timeframe)).delete({ count: "exact" }).lt("bar_time", end);
      if (start) query = query.gte("bar_time", start);
      if (batch) query = query.in("ticker", batch);
      const { count, error } = await query;
      if (error) throw new Error(`Intraday retention failed: ${error.message}`);
      total += count ?? 0;
    }
    return total;
  }
}
