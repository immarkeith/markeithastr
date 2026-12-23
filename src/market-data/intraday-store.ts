import { supabaseAdmin } from "../integrations/supabase/client.server.js";
import { chunks } from "./gaps.js";
import type { IntradayRetentionStore } from "./intraday.js";
import { barKey, type IntradayBar, type IntradayTimeframe } from "./types.js";
const tableFor = (timeframe: IntradayTimeframe) => timeframe === "15Min" ? "intraday_bars_15m" as const : timeframe === "5Min" ? "intraday_bars_5m" as const : "intraday_bars_1h" as const;
const key = (b: IntradayBar) => `${b.ticker}\u0000${new Date(b.bar_time).toISOString()}`;
const same = (a: IntradayBar, b: IntradayBar) => a.open === b.open && a.high === b.high && a.low === b.low && a.close === b.close && a.volume === b.volume;
export type ArchiveKeyLookup = (start: string, end: string, tickers: string[]) => Promise<Set<string>>;
export class UniversalIntradayStore implements IntradayRetentionStore {
  /** archiveKeys is consulted only for daily records the database no longer holds (already moved to Drive). */
  constructor(private readonly db: typeof supabaseAdmin = supabaseAdmin, private readonly archiveKeys?: ArchiveKeyLookup) {}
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
  async readBefore(timeframe: IntradayTimeframe, before: string): Promise<IntradayBar[]> {
    const rows: IntradayBar[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await this.db.from(tableFor(timeframe)).select("ticker,bar_time,open,high,low,close,volume").lt("bar_time", before)
        .order("bar_time").order("ticker").range(from, from + 999);
      if (error) throw new Error(`Intraday retention read failed: ${error.message}`);
      for (const b of data) rows.push({ ticker: b.ticker, bar_time: new Date(b.bar_time).toISOString(), open: Number(b.open), high: Number(b.high), low: Number(b.low), close: Number(b.close), volume: Number(b.volume) });
      if (data.length < 1000) break;
    }
    return rows;
  }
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
  async dailyKeys(pairs: Array<{ ticker: string; date: string }>): Promise<Set<string>> {
    const found = new Set<string>();
    if (!pairs.length) return found;
    const tickers = [...new Set(pairs.map((p) => p.ticker))], dates = pairs.map((p) => p.date).sort();
    const start = dates[0]!, end = dates.at(-1)!;
    for (const batch of chunks(tickers, 100)) for (let from = 0; ; from += 1000) {
      const { data, error } = await this.db.from("daily_bars").select("ticker,bar_date").in("ticker", batch).gte("bar_date", start).lte("bar_date", end)
        .order("ticker").order("bar_date").range(from, from + 999);
      if (error) throw new Error(`Daily confirmation failed: ${error.message}`);
      for (const row of data) found.add(barKey(row.ticker, row.bar_date));
      if (data.length < 1000) break;
    }
    if (this.archiveKeys && pairs.some((p) => !found.has(barKey(p.ticker, p.date)))) for (const key of await this.archiveKeys(start, end, tickers)) found.add(key);
    return found;
  }
}
