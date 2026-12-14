import { supabaseAdmin } from "../integrations/supabase/client.server";
import { chunks } from "./gaps";
import type { VerifiedIntradaySink } from "./intraday";
import type { IntradayBar, IntradayTimeframe } from "./types";
const tableFor = (timeframe: IntradayTimeframe) => timeframe === "5Min" ? "intraday_bars_5m" as const : "intraday_bars_1h" as const;
const key = (b: IntradayBar) => `${b.ticker}\u0000${new Date(b.bar_time).toISOString()}`;
const same = (a: IntradayBar, b: IntradayBar) => a.open === b.open && a.high === b.high && a.low === b.low && a.close === b.close && a.volume === b.volume;
export class UniversalIntradayStore implements VerifiedIntradaySink {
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
    // Read back each bounded batch; all supplied prices must match exactly before retention can execute.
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
      for (const b of batch) { const stored = found.get(key(b)); if (!stored || !same(stored,b)) throw new Error("Intraday readback mismatch; no pruning permitted"); }
    }
    return unique.size;
  }
  async pruneBefore(timeframe: IntradayTimeframe, cutoff: string): Promise<number> {
    const { count, error } = await this.db.from(tableFor(timeframe)).delete({ count:"exact" }).lt("bar_time",cutoff);
    if (error) throw new Error(`Intraday retention failed: ${error.message}`);
    return count ?? 0;
  }
}
