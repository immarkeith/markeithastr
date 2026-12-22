import { canPublishIntradayStatus } from "../src/market-data/collection-status";
import { readFile } from "node:fs/promises";
import { AlpacaMarketDataClient } from "../src/market-data/alpaca";
import { collectIntraday, commitIntraday, type HoldingSnapshot } from "../src/market-data/intraday";
import { RETENTION_RULES, updateRetention, type UniverseRow } from "../src/market-data/retention-screen";
function arg(name: string): string | undefined { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i+1] : undefined; }
function env(name: string): string { const value = process.env[name]; if (!value) throw new Error(`Missing ${name}`); return value; }
async function main() {
  const now = arg("now") ? new Date(arg("now")!) : new Date();
  const backfill = process.argv.includes("--backfill");
  const snapshotPath = arg("holdings") ?? process.env["ASTR_HOLDING_SNAPSHOTS_FILE"];
  // Self-healing: a missing, incomplete or out-of-date holdings file never stops collection; the market ETFs are still pulled.
  let snapshots: HoldingSnapshot[] = [], holdingsWarning: string | null = null;
  if (snapshotPath) {
    try {
      const parsed = JSON.parse(await readFile(snapshotPath,"utf8")) as HoldingSnapshot[];
      const { RESEARCHERS } = await import("../src/researchers/registry");
      const expected = [...Object.keys(RESEARCHERS), "sports"];
      if (!Array.isArray(parsed) || parsed.length !== expected.length || expected.some((id) => !parsed.some((s) => s.researcher === id))) throw new Error("Holding snapshots must include every configured researcher/version, including Sports");
      snapshots = parsed;
    } catch (error) { holdingsWarning = `Holdings file unusable (${error instanceof Error ? error.message : "unknown"}); holdings not added`; }
  }
  const monitoredPath = arg("monitored");
  const monitoredTickers = monitoredPath ? JSON.parse(await readFile(monitoredPath,"utf8")) as string[] : undefined;
  const client = new AlpacaMarketDataClient({ keyId:env("ALPACA_LIVE_KEY_ID"),secretKey:env("ALPACA_LIVE_SECRET_KEY"),tradingBaseUrl:process.env["ALPACA_LIVE_ENDPOINT"] ?? "https://api.alpaca.markets" });
  const write = process.argv.includes("--write");
  // Whole-market screening rows; if they cannot be read, collection continues with the owner-guaranteed names only.
  const { automaticGroups } = await import("./retention-screen");
  const { easternDate } = await import("../src/market-data/calendar");
  const automatic = await automaticGroups(easternDate(now));
  let universe: UniverseRow[] = [], universeWarning: string | null = null;
  const universeStore = process.env["SUPABASE_URL"] ? new (await import("../src/market-data/intraday-universe-store")).IntradayUniverseStore() : null;
  try { if (universeStore) universe = await universeStore.readAll(); if (!universe.length) universeWarning = "Screening list is empty; collecting guaranteed names only until the after-close screen runs"; }
  catch (error) { universeWarning = `Screening list unreadable (${error instanceof Error ? error.message : "unknown"}); collecting guaranteed names only`; }
  const plan = { now, snapshots, fallbackToCore: true, universe, automatic, ...(monitoredTickers ? { monitoredTickers } : {}) };
  const result = await collectIntraday(client, { ...plan, backfill });
  holdingsWarning ??= result.holdingsWarning ? `${result.holdingsWarning}; holdings not added` : null;
  for (const warning of [holdingsWarning, universeWarning]) if (warning) console.warn(`::warning::${warning}`);
  const date = result.sessionDate ?? result.asOf ?? easternDate(now);
  const next = updateRetention(universe, result.qualified, date);
  const retained = new Set(next.retained);
  const kept = result.bars.filter((b) => retained.has(b.ticker));
  const summary = { mode: result.mode, asOf: result.asOf, scannedStocks: result.tickers.length, receivedBars: result.bars.length, listSize: next.retained.length, addedToList: next.added.length,
    retainedBars: kept.length, holdingSources: holdingsWarning ? 0 : snapshots.length, holdingsWarning, universeWarning };
  if (!write) { console.log(JSON.stringify({ ...summary, written: false }, null, 2)); return; }
  const { supabaseAdmin } = await import("../src/integrations/supabase/client.server");
  // Reconcile every completed bar returned for the current session on every run.
  // Only insert missing keys; existing completed bars remain untouched.
  const existing = new Set<string>();
  if (kept.length) {
    const times = kept.map(b => b.bar_time).sort();
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await supabaseAdmin.from("intraday_bars_15m").select("ticker,bar_time").gte("bar_time", times[0]!).lte("bar_time", times.at(-1)!).order("ticker").order("bar_time").range(offset, offset + 999);
      if (error) throw new Error(`Cannot verify missing bars: ${error.message}`);
      for (const b of data) existing.add(`${b.ticker}|${new Date(b.bar_time).toISOString()}`);
      if (data.length < 1000) break;
    }
  }
  const toWrite = kept.filter(b => !existing.has(`${b.ticker}|${new Date(b.bar_time).toISOString()}`));
  const report = await supabaseAdmin.rpc("intraday_storage_report");
  if (report.error) throw new Error(`Cannot verify storage budget: ${report.error.message}`);
  const sizes = report.data as { database_bytes?: number; bars_15m_bytes?: number; bars_5m_bytes?: number; bars_1h_bytes?: number } | null;
  const bytes = Number(sizes?.database_bytes), intradayBytes = Number(sizes?.bars_15m_bytes) + Number(sizes?.bars_5m_bytes) + Number(sizes?.bars_1h_bytes);
  if (!Number.isFinite(bytes) || !Number.isFinite(intradayBytes)) throw new Error("Cannot verify storage budget: unreadable size report");
  // Owner alert: time to move older bars to Google Drive. Collection continues until the hard budget below.
  const storageAlert = intradayBytes >= RETENTION_RULES.warnBytes;
  if (storageAlert) console.warn(`::warning::STORAGE ALERT: intraday data is ${(intradayBytes / 1e6).toFixed(0)} MB (warning level ${RETENTION_RULES.warnBytes / 1e6} MB). Export older bars to Google Drive.`);
  if (toWrite.length) {
    const budget = Number(arg("budget-bytes") ?? process.env["ASTR_STORAGE_BUDGET_BYTES"] ?? 430000000);
    if (!Number.isSafeInteger(budget) || budget <= 0 || budget > 450000000) throw new Error("Storage budget must leave free-tier headroom (at most 450000000 bytes)");
    if (bytes + toWrite.length * 150 >= budget) throw new Error("Storage budget reached; no writes or pruning performed");
  }
  if (universeStore && next.changed.length && result.mode !== "outside_regular_session") await universeStore.upsert(next.changed);
  const { UniversalIntradayStore } = await import("../src/market-data/intraday-store");
  // Ageing runs on every write run, in or out of market hours; the Drive archive is opened only if a year-old day is not in the database.
  const store = new UniversalIntradayStore(supabaseAdmin, async (start, end, tickers) => {
    const { openHistory } = await import("../src/market-data/history");
    return (await openHistory({ includeDatabase: false })).archiveKeys(start, end, tickers);
  });
  const stored = await commitIntraday(store, toWrite, now);
  if (result.sessionDate && canPublishIntradayStatus({ backfill, mode: result.mode, barCount: result.bars.length, sessionDate: result.sessionDate, universeWarning })) {
    const { recordCollection } = await import("../src/market-data/collection-status");
    try { await recordCollection(supabaseAdmin, client, {
      source: "intraday", completed_at: new Date().toISOString(), session_date: result.sessionDate,
      bars_pulled: result.bars.length, bars_qualified: kept.length,
      scanned_stocks: result.tickers.length, qualified_stocks: new Set(kept.map((b) => b.ticker)).size,
    }); } catch { console.warn("::warning::Data saved, but the banner summary could not be refreshed; previous telemetry remains unchanged"); }
  }
  console.log(JSON.stringify({ ...summary, written: true, databaseMegabytes: Math.round(bytes / 1e6), intradayMegabytes: Math.round(intradayBytes / 1e6), storageAlert, ...stored }, null, 2));
}
main().catch((error: unknown) => { console.error(error instanceof Error ? error.message : "Intraday collection failed"); process.exitCode=1; });
