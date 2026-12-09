import { supabaseAdmin } from "../integrations/supabase/client.server";
import { chunks } from "../market-data/gaps";
import type { IntradayBar, IntradayTimeframe } from "../market-data/types";

type AdminClient = typeof supabaseAdmin;
type IntradayTable = "intraday_bars_5m" | "intraday_bars_1h";

const key = (ticker: string, timestamp: string) => `${ticker}\u0000${new Date(timestamp).toISOString()}`;
const tableFor = (timeframe: IntradayTimeframe): IntradayTable => timeframe === "5Min" ? "intraday_bars_5m" : "intraday_bars_1h";

/** Targeted held-stock storage. The only deletion path is the private, timestamp-driven retention RPC. */
export class SupabaseIntradayStore {
  constructor(private readonly db: AdminClient = supabaseAdmin) {}

  private async upsertAndVerify(input: IntradayBar[], timeframe: IntradayTimeframe): Promise<number> {
    if (input.length === 0) return 0;
    const table = tableFor(timeframe);
    const unique = new Map(input.map((bar) => [key(bar.ticker, bar.bar_time), { ...bar, bar_time: new Date(bar.bar_time).toISOString() }]));
    const bars = [...unique.values()];
    for (const batch of chunks(bars, 500)) {
      const { error } = await this.db.from(table).upsert(batch, { onConflict: "ticker,bar_time" });
      if (error) throw new Error(`Could not save targeted intraday bars: ${error.message}`);
    }
    const tickers = [...new Set(bars.map((bar) => bar.ticker))];
    const timestamps = bars.map((bar) => Date.parse(bar.bar_time));
    const start = new Date(Math.min(...timestamps)).toISOString();
    const end = new Date(Math.max(...timestamps)).toISOString();
    const found = new Map<string, { open: number; high: number; low: number; close: number; volume: number }>();
    const pageSize = 1000;
    for (let from = 0; ; from += pageSize) {
      const { data, error } = await this.db.from(table).select("ticker,bar_time,open,high,low,close,volume")
        .in("ticker", tickers).gte("bar_time", start).lte("bar_time", end).order("bar_time").range(from, from + pageSize - 1);
      if (error) throw new Error(`Could not verify committed intraday bars: ${error.message}`);
      for (const bar of data) found.set(key(bar.ticker, bar.bar_time), { open: Number(bar.open), high: Number(bar.high), low: Number(bar.low), close: Number(bar.close), volume: Number(bar.volume) });
      if (data.length < pageSize) break;
    }
    for (const bar of bars) {
      const stored = found.get(key(bar.ticker, bar.bar_time));
      if (!stored || stored.open !== bar.open || stored.high !== bar.high || stored.low !== bar.low || stored.close !== bar.close || stored.volume !== bar.volume) {
        throw new Error(`Intraday commit verification failed for ${bar.ticker} at ${bar.bar_time}; nothing was pruned`);
      }
    }
    return bars.length;
  }

  async syncVerified(bars5m: IntradayBar[], bars1h: IntradayBar[], now = new Date()) {
    const verified5m = await this.upsertAndVerify(bars5m, "5Min");
    const verified1h = await this.upsertAndVerify(bars1h, "1Hour");
    const { data, error } = await this.db.rpc("prune_intraday_bars", { p_now: now.toISOString() });
    if (error) throw new Error(`Intraday bars were saved, but retention pruning failed: ${error.message}`);
    const row = data[0];
    if (!row) throw new Error("Intraday retention returned no audit counts");
    return { verified5m, verified1h, pruned5m: Number(row.five_minute_deleted), pruned1h: Number(row.hourly_deleted) };
  }
}
