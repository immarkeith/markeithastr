import { canPublishIntradayStatus } from "../src/market-data/collection-status";
import { failureReason, recordAttempt, scheduledFor, type AttemptStatus } from "../src/market-data/collection-attempts";
import type { SupabaseClient } from "@supabase/supabase-js";
import { readFile } from "node:fs/promises";
import { AlpacaMarketDataClient } from "../src/market-data/alpaca";
import { auditCoverage, collectIntraday, commitIntraday, type HoldingSnapshot } from "../src/market-data/intraday";
import { RETENTION_RULES, updateRetention, type UniverseRow } from "../src/market-data/retention-screen";
function arg(name: string): string | undefined { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i+1] : undefined; }
function env(name: string): string { const value = process.env[name]; if (!value) throw new Error(`Missing ${name}`); return value; }
interface Outcome { status: AttemptStatus; mode: string; sessionDate: string | null; barsReceived: number; barsSaved: number; failure: string | null }
/** Every stored fifteen-minute key between two bar times, read in pages. */
async function storedKeys(db: SupabaseClient, first: string, last: string): Promise<Set<string>> {
  const keys = new Set<string>();
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await db.from("intraday_bars_15m").select("ticker,bar_time").gte("bar_time", first).lte("bar_time", last).order("ticker").order("bar_time").range(offset, offset + 999);
    if (error) throw new Error(`Cannot verify stored bars: ${error.message}`);
    for (const b of data) keys.add(`${b["ticker"]}|${new Date(b["bar_time"] as string).toISOString()}`);
    if (data.length < 1000) return keys;
  }
}
async function main(now: Date): Promise<Outcome> {
  const backfill = process.argv.includes("--backfill"), audit = process.argv.includes("--audit");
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
  const result = await collectIntraday(client, { ...plan, backfill, audit });
  holdingsWarning ??= result.holdingsWarning ? `${result.holdingsWarning}; holdings not added` : null;
  for (const warning of [holdingsWarning, universeWarning]) if (warning) console.warn(`::warning::${warning}`);
  const date = result.sessionDate ?? result.asOf ?? easternDate(now);
  const next = updateRetention(universe, result.qualified, date);
  // The after-close check fills bars for the list as it stands (plus guaranteed names); it never changes the list itself.
  const retained = new Set(audit ? [...universe.filter((r) => r.retained).map((r) => r.ticker), ...result.qualified.keys()] : next.retained);
  const kept = result.bars.filter((b) => retained.has(b.ticker));
  const summary = { mode: result.mode, asOf: result.asOf, scannedStocks: result.tickers.length, receivedBars: result.bars.length, listSize: next.retained.length, addedToList: next.added.length,
    retainedBars: kept.length, holdingSources: holdingsWarning ? 0 : snapshots.length, holdingsWarning, universeWarning };
  const idle = result.mode === "outside_regular_session";
  if (!write) {
    // Dry-run check: read-only comparison of the finished session with what is stored; nothing is written.
    let preview: ReturnType<typeof auditCoverage> | null = null;
    if (audit && result.sessionOpen && result.sessionClose && process.env["SUPABASE_URL"]) {
      const { supabaseAdmin } = await import("../src/integrations/supabase/client.server");
      const span = kept.map((b) => b.bar_time).sort();
      preview = auditCoverage(result.sessionOpen, result.sessionClose, result.bars, kept, kept.length ? await storedKeys(supabaseAdmin as unknown as SupabaseClient, span[0]!, span.at(-1)!) : new Set<string>());
    }
    console.log(JSON.stringify({ ...summary, written: false, ...(preview ? { audit: { session: result.sessionDate, intervals: `${preview.coveredIntervals}/${preview.expectedIntervals}`, barsThatWouldBeRecovered: preview.unsavedBars, missingIntervals: preview.missingIntervals } } : {}) }, null, 2)); return { status: "skipped", mode: "dry_run", sessionDate: result.sessionDate, barsReceived: result.bars.length, barsSaved: 0, failure: null }; }
  const { supabaseAdmin } = await import("../src/integrations/supabase/client.server");
  // Reconcile every completed bar returned for the current session on every run.
  // Only insert missing keys; existing completed bars remain untouched.
  const times = kept.map((b) => b.bar_time).sort();
  const existing = kept.length ? await storedKeys(supabaseAdmin as unknown as SupabaseClient, times[0]!, times.at(-1)!) : new Set<string>();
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
  if (universeStore && !audit && next.changed.length && !idle) await universeStore.upsert(next.changed);
  const { UniversalIntradayStore } = await import("../src/market-data/intraday-store");
  // Ageing runs on every write run, in or out of market hours; the Drive archive is opened only if a year-old day is not in the database.
  const store = new UniversalIntradayStore(supabaseAdmin, async (start, end, tickers) => {
    const { openHistory } = await import("../src/market-data/history");
    return (await openHistory({ includeDatabase: false })).archiveKeys(start, end, tickers);
  });
  const stored = await commitIntraday(store, toWrite, now);
  // After-close completeness: read back what is stored and compare it with everything the provider returned for the session.
  let coverage: ReturnType<typeof auditCoverage> | null = null;
  if (audit && result.sessionOpen && result.sessionClose) {
    const readback = kept.length ? await storedKeys(supabaseAdmin as unknown as SupabaseClient, times[0]!, times.at(-1)!) : new Set<string>();
    coverage = auditCoverage(result.sessionOpen, result.sessionClose, result.bars, kept, readback);
  }
  // A check of an earlier day must not replace today's totals on the banner.
  const current = !audit || result.sessionDate === easternDate(now);
  if (current && result.sessionDate && canPublishIntradayStatus({ backfill, mode: result.mode, barCount: result.bars.length, sessionDate: result.sessionDate, universeWarning })) {
    const { recordCollection } = await import("../src/market-data/collection-status");
    try { await recordCollection(supabaseAdmin, client, {
      source: "intraday", completed_at: new Date().toISOString(), session_date: result.sessionDate,
      bars_pulled: result.bars.length, bars_qualified: kept.length,
      scanned_stocks: result.tickers.length, qualified_stocks: new Set(kept.map((b) => b.ticker)).size,
    }); } catch { console.warn("::warning::Data saved, but the banner summary could not be refreshed; previous telemetry remains unchanged"); }
  }
  console.log(JSON.stringify({ ...summary, written: true, databaseMegabytes: Math.round(bytes / 1e6), intradayMegabytes: Math.round(intradayBytes / 1e6), storageAlert, ...stored,
    ...(coverage ? { audit: { session: result.sessionDate, intervals: `${coverage.coveredIntervals}/${coverage.expectedIntervals}`, recoveredBars: toWrite.length, ...coverage } } : {}) }, null, 2));
  const base = { mode: audit ? "after_close_audit" : result.mode, sessionDate: result.sessionDate, barsReceived: result.bars.length, barsSaved: toWrite.length };
  if (coverage && !coverage.complete) return { ...base, status: "failed", failure: `Session incomplete: ${coverage.missingIntervals.length} of ${coverage.expectedIntervals} intervals have no provider bars; ${coverage.unsavedBars} retained bars not stored` };
  return { ...base, status: idle ? "skipped" : "success", failure: null };
}
/** Every run that may write leaves one row in the private attempt log, whether it succeeded, failed or had nothing to do. */
async function run() {
  const now = arg("now") ? new Date(arg("now")!) : new Date(), started = new Date();
  let outcome: Outcome;
  try { outcome = await main(now); }
  catch (error) {
    console.error(error instanceof Error ? error.message : "Intraday collection failed");
    outcome = { status: "failed", mode: "error", sessionDate: null, barsReceived: 0, barsSaved: 0, failure: failureReason(error) };
  }
  if (outcome.failure && outcome.mode !== "error") console.error(outcome.failure);
  if (outcome.status === "failed") process.exitCode = 1;
  if (!process.argv.includes("--write") || !process.env["SUPABASE_URL"]) return;
  try {
    const { supabaseAdmin } = await import("../src/integrations/supabase/client.server");
    await recordAttempt(supabaseAdmin as unknown as SupabaseClient, {
      source: process.argv.includes("--audit") ? "audit" : "intraday", trigger: process.env["ASTR_TRIGGER"] || "manual",
      scheduled_for: scheduledFor(process.env["ASTR_SCHEDULE"], started), started_at: started.toISOString(), finished_at: new Date().toISOString(),
      status: outcome.status, mode: outcome.mode, session_date: outcome.sessionDate, bars_received: outcome.barsReceived, bars_saved: outcome.barsSaved, failure_reason: outcome.failure,
    });
  } catch (error) { console.warn(`::warning::Collection attempt was not logged: ${failureReason(error)}`); }
}
void run();
