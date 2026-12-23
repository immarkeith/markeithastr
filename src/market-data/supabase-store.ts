import { supabaseAdmin } from "../integrations/supabase/client.server.js";
import type { Json } from "../integrations/supabase/types.js";
import { chunks } from "./gaps.js";
import { sameBar } from "./bar-csv.js";
import type { MarketDataStore, RunStatus } from "./store.js";
import {
  barKey,
  type Baseline,
  type DailyBar,
  type GapRecord,
  type RunSummary,
  type TickerRange,
} from "./types.js";

type AdminClient = typeof supabaseAdmin;

function required<T>(value: T | null | undefined, label: string): T {
  if (value === null || value === undefined) throw new Error(`Missing ${label}`);
  return value;
}

export class SupabaseMarketDataStore implements MarketDataStore {
  constructor(private readonly db: AdminClient = supabaseAdmin) {}

  async getBaseline(): Promise<Baseline> {
    const { data, error } = await this.db.rpc("market_data_baseline");
    if (error) throw new Error(`Could not verify daily_bars baseline: ${error.message}`);
    const row = required(data[0], "daily_bars baseline row");
    return {
      row_count: Number(row.row_count),
      ticker_count: Number(row.ticker_count),
      first_date: row.first_date,
      last_date: row.last_date,
    };
  }

  async getTickerRanges(): Promise<TickerRange[]> {
    const output: TickerRange[] = [];
    const pageSize = 1000;
    for (let from = 0; ; from += pageSize) {
      const { data, error } = await this.db
        .rpc("market_data_ticker_ranges")
        .range(from, from + pageSize - 1);
      if (error) throw new Error(`Could not read ticker ranges: ${error.message}`);
      output.push(...data.map((row) => ({
        ticker: row.ticker,
        first_date: row.first_date,
        last_date: row.last_date,
      })));
      if (data.length < pageSize) return output;
    }
  }

  async getExistingBarKeys(start: string, end: string, tickers?: string[]): Promise<Set<string>> {
    const output = new Set<string>();
    const pageSize = 1000;
    for (let from = 0; ; from += pageSize) {
      let query = this.db
        .from("daily_bars")
        .select("ticker,bar_date")
        .gte("bar_date", start)
        .lte("bar_date", end)
        .order("ticker")
        .order("bar_date");
      if (tickers && tickers.length > 0) query = query.in("ticker", tickers);
      const { data, error } = await query.range(from, from + pageSize - 1);
      if (error) throw new Error(`Could not read existing daily bars: ${error.message}`);
      for (const row of data) output.add(barKey(row.ticker, row.bar_date));
      if (data.length < pageSize) return output;
    }
  }

  async upsertBars(bars: DailyBar[]): Promise<void> {
    if (!bars.length) return;
    const budget = Number(process.env["ASTR_STORAGE_BUDGET_BYTES"] ?? 350000000);
    if (!Number.isSafeInteger(budget) || budget <= 0 || budget > 450000000) throw new Error("Daily storage budget must leave free-tier headroom");
    const report = await this.db.rpc("sports_storage_report");
    if (report.error) throw new Error(`Cannot verify daily storage budget: ${report.error.message}`);
    const bytes = Number((report.data as { database_bytes?: number } | null)?.database_bytes);
    if (!Number.isFinite(bytes) || bytes + bars.length * 512 >= budget) throw new Error("Daily storage budget reached; no prices were deleted");
    for (const batch of chunks(bars, 1000)) {
      const { error } = await this.db
        .from("daily_bars")
        .upsert(batch, { onConflict: "ticker,bar_date" });
      if (error) throw new Error(`Could not store daily bars: ${error.message}`);
      const dates = batch.map((bar) => bar.bar_date).sort();
      const tickers = [...new Set(batch.map((bar) => bar.ticker))];
      const found = new Map<string, DailyBar>();
      for (let from = 0; ; from += 1000) {
        const result = await this.db.from("daily_bars").select("ticker,bar_date,open,high,low,close,volume")
          .in("ticker", tickers).gte("bar_date", dates[0]!).lte("bar_date", dates.at(-1)!)
          .order("ticker").order("bar_date").range(from, from + 999);
        if (result.error) throw new Error(`Daily commit verification failed: ${result.error.message}`);
        for (const bar of result.data) found.set(barKey(bar.ticker, bar.bar_date), { ...bar, open: Number(bar.open), high: Number(bar.high), low: Number(bar.low), close: Number(bar.close), volume: Number(bar.volume) });
        if (result.data.length < 1000) break;
      }
      for (const bar of batch) {
        const saved = found.get(barKey(bar.ticker, bar.bar_date));
        if (!saved || !sameBar(saved, bar)) throw new Error(`Daily commit verification mismatch for ${bar.ticker} ${bar.bar_date}`);
      }
    }
  }

  async upsertGaps(gaps: GapRecord[]): Promise<void> {
    for (const batch of chunks(gaps, 1000)) {
      const { error } = await this.db
        .from("market_data_gaps")
        .upsert(batch, { onConflict: "ticker,bar_date" });
      if (error) throw new Error(`Could not store market-data gap status: ${error.message}`);
    }
  }

  async createRun(mode: RunSummary["mode"], start: string, end: string): Promise<string> {
    const { data, error } = await this.db
      .from("market_data_runs")
      .insert({ mode, status: "running", requested_start: start, requested_end: end })
      .select("id")
      .single();
    if (error) throw new Error(`Could not start market-data audit: ${error.message}`);
    return data.id;
  }

  async finishRun(id: string, status: RunStatus, summary: RunSummary): Promise<void> {
    const { error } = await this.db
      .from("market_data_runs")
      .update({
        status,
        expected_sessions: summary.expectedSessions,
        tickers_scanned: summary.tickersScanned,
        bars_received: summary.barsReceived,
        bars_written: summary.barsWritten,
        gaps_found: summary.gapsFound,
        verified_no_bar: summary.verifiedNoBar,
        unresolved_gaps: summary.unresolvedGaps,
        error_count: summary.errorCount,
        details: (summary.details ?? {}) as NonNullable<Json>,
        finished_at: new Date().toISOString(),
      })
      .eq("id", id);
    if (error) throw new Error(`Could not finish market-data audit: ${error.message}`);
    if (status === "completed" && summary.mode === "daily" && summary.barsReceived > 0) {
      const { recordCollection } = await import("./collection-status.js");
      const { AlpacaMarketDataClient } = await import("./alpaca.js");
      const keyId = process.env["ALPACA_LIVE_KEY_ID"], secretKey = process.env["ALPACA_LIVE_SECRET_KEY"];
      if (!keyId || !secretKey) { console.warn("Data saved; calendar credentials missing for banner telemetry"); return; }
      try { await recordCollection(this.db, new AlpacaMarketDataClient({ keyId, secretKey,
        tradingBaseUrl: process.env["ALPACA_LIVE_ENDPOINT"] ?? "https://api.alpaca.markets" }), {
        source: "daily", completed_at: new Date().toISOString(), session_date: Array.isArray(summary.details?.["sessions"])
          ? String(summary.details["sessions"].at(-1) ?? summary.requestedEnd) : summary.requestedEnd,
        bars_pulled: null, bars_qualified: null, scanned_stocks: null, qualified_stocks: null,
      }); } catch { console.warn("Data saved, but the banner summary could not be refreshed; previous telemetry remains unchanged"); }
    }
  }

  async failRun(id: string, start: string, end: string, message: string): Promise<void> {
    const summary: RunSummary = {
      mode: "catch-up",
      requestedStart: start,
      requestedEnd: end,
      expectedSessions: 0,
      tickersScanned: 0,
      barsReceived: 0,
      barsWritten: 0,
      gapsFound: 0,
      verifiedNoBar: 0,
      unresolvedGaps: 0,
      errorCount: 1,
      details: { error: message.slice(0, 1000) },
    };
    await this.finishRun(id, "failed", summary);
  }
}
