import type { SupabaseClient } from "@supabase/supabase-js";
import type { AlpacaMarketDataClient } from "./alpaca.js";
import { easternDate } from "./calendar.js";
import { canPublishIntradayStatus } from "./collection-status.js";
import { failureReason, type AttemptStatus } from "./collection-attempts.js";
import { auditCoverage, collectIntraday, commitIntraday, STORAGE_STOP_BYTES, type HoldingSnapshot } from "./intraday.js";
import { RETENTION_RULES, updateRetention, type ScreenGroup, type UniverseRow } from "./retention-screen.js";

export interface IntradayOutcome { status: AttemptStatus; mode: string; sessionDate: string | null; barsReceived: number; barsSaved: number; failure: string | null }
export interface IntradayRunOptions {
  now: Date; client: AlpacaMarketDataClient; write: boolean; backfill?: boolean; audit?: boolean;
  /** After-close check of one specific completed session instead of the latest. */
  session?: string;
  snapshots?: HoldingSnapshot[]; holdingsWarning?: string | null; monitoredTickers?: string[];
  /** Owner-guaranteed names kept without a score. Names already on the saved list are covered even when this is short. */
  automatic: Partial<Record<ScreenGroup, string[]>>; budgetBytes?: number;
}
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
/**
 * One collection run, shared by the GitHub collector and the Vercel backup: scan, keep the retained list, store only missing keys,
 * read back and (for the after-close check) verify every fifteen-minute interval. Existing bars are never rewritten.
 */
export async function runIntraday(options: IntradayRunOptions): Promise<IntradayOutcome> {
  const { now, client, write, automatic } = options, backfill = Boolean(options.backfill), audit = Boolean(options.audit);
  const snapshots = options.snapshots ?? [];
  let holdingsWarning = options.holdingsWarning ?? null;
  let universe: UniverseRow[] = [], universeWarning: string | null = null;
  // A qualification-write failure is reported after the bars have had their chance to save.
  let qualificationFailure: string | null = null;
  const universeStore = process.env["SUPABASE_URL"] ? new (await import("./intraday-universe-store.js")).IntradayUniverseStore() : null;
  try { if (universeStore) universe = await universeStore.readAll(); if (!universe.length) universeWarning = "Screening list is empty; collecting guaranteed names only until the after-close screen runs"; }
  catch (error) { universeWarning = `Screening list unreadable (${error instanceof Error ? error.message : "unknown"}); collecting guaranteed names only`; }
  const plan = { now, snapshots, fallbackToCore: true, universe, automatic, ...(options.monitoredTickers ? { monitoredTickers: options.monitoredTickers } : {}), ...(options.session ? { session: options.session } : {}) };
  const result = await collectIntraday(client, { ...plan, backfill, audit });
  holdingsWarning ??= result.holdingsWarning ? `${result.holdingsWarning}; holdings not added` : null;
  for (const warning of [holdingsWarning, universeWarning]) if (warning) console.warn(`::warning::${warning}`);
  const date = result.sessionDate ?? result.asOf ?? easternDate(now);
  const next = updateRetention(universe, result.qualified, date);
  // The after-close check fills bars for the list as it stands (plus guaranteed names); it never changes the list itself.
  const retained = new Set(audit ? [...universe.filter((r) => r.retained).map((r) => r.ticker), ...result.qualified.keys()] : next.retained);
  const kept = result.bars.filter((b) => retained.has(b.ticker));
  const summary = { mode: result.mode, asOf: result.asOf, scannedStocks: result.tickers.length, receivedBars: result.bars.length, listSize: next.retained.length, addedToList: next.added.length,
    qualifiedStocks: [...result.qualified.values()].filter((groups) => groups.length > 0).length,
    retainedBars: kept.length, holdingSources: holdingsWarning ? 0 : snapshots.length, holdingsWarning, universeWarning };
  const idle = result.mode === "outside_regular_session";
  if (!write) {
    // Dry-run check: read-only comparison of the finished session with what is stored; nothing is written.
    let preview: ReturnType<typeof auditCoverage> | null = null;
    if (audit && result.sessionOpen && result.sessionClose && process.env["SUPABASE_URL"]) {
      const { supabaseAdmin } = await import("../integrations/supabase/client.server.js");
      const span = kept.map((b) => b.bar_time).sort();
      preview = auditCoverage(result.sessionOpen, result.sessionClose, result.bars, kept, kept.length ? await storedKeys(supabaseAdmin as unknown as SupabaseClient, span[0]!, span.at(-1)!) : new Set<string>());
    }
    console.log(JSON.stringify({ ...summary, written: false, ...(preview ? { audit: { session: result.sessionDate, intervals: `${preview.coveredIntervals}/${preview.expectedIntervals}`, barsThatWouldBeRecovered: preview.unsavedBars, missingIntervals: preview.missingIntervals } } : {}) }, null, 2)); return { status: "skipped", mode: "dry_run", sessionDate: result.sessionDate, barsReceived: result.bars.length, barsSaved: 0, failure: null }; }
  const { supabaseAdmin } = await import("../integrations/supabase/client.server.js");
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
  // The owner's single storage alert. The after-close job then attempts the normal safe archive cleanup; the working window is never cut short.
  const storageAlert = bytes >= RETENTION_RULES.warnBytes;
  if (storageAlert) console.warn(`::warning::STORAGE ALERT: the database is ${(bytes / 1e6).toFixed(0)} MB (warning level ${RETENTION_RULES.warnBytes / 1e6} MB). Verified archive cleanup will be attempted after the close.`);
  if (toWrite.length) {
    const budget = options.budgetBytes ?? STORAGE_STOP_BYTES;
    if (!Number.isSafeInteger(budget) || budget <= 0 || budget > 450000000) throw new Error("Storage budget must leave free-tier headroom (at most 450000000 bytes)");
    if (bytes + toWrite.length * 150 >= budget) throw new Error("Storage budget reached; no writes or pruning performed");
  }
  if (universeStore && !audit && next.changed.length && !idle) await universeStore.upsert(next.changed);
  // When each stock qualified today. A logging problem must not stop bars being saved, but it does fail this run.
  if (universeStore && !audit && !backfill && !idle && result.sessionDate) {
    try { await universeStore.recordQualifications(result.sessionDate, now.toISOString(), result.qualified); }
    catch (error) {
      qualificationFailure = `Live qualification save failed: ${failureReason(error)}`;
      console.error(`::error::${qualificationFailure}`);
    }
  }
  const { UniversalIntradayStore } = await import("./intraday-store.js");
  // Collection only adds bars. Removal happens solely in the verified Drive archive cleanup.
  const stored = await commitIntraday(new UniversalIntradayStore(supabaseAdmin), toWrite);
  // After-close completeness: read back what is stored and compare it with everything the provider returned for the session.
  let coverage: ReturnType<typeof auditCoverage> | null = null;
  if (audit && result.sessionOpen && result.sessionClose) {
    const readback = kept.length ? await storedKeys(supabaseAdmin as unknown as SupabaseClient, times[0]!, times.at(-1)!) : new Set<string>();
    coverage = auditCoverage(result.sessionOpen, result.sessionClose, result.bars, kept, readback);
  }
  // A check of an earlier day must not replace today's totals on the banner.
  const current = !audit || result.sessionDate === easternDate(now);
  if (current && result.sessionDate && canPublishIntradayStatus({ backfill, mode: result.mode, barCount: result.bars.length, sessionDate: result.sessionDate, universeWarning })) {
    const { recordCollection } = await import("./collection-status.js");
    try { await recordCollection(supabaseAdmin, client, {
      source: "intraday", completed_at: new Date().toISOString(), session_date: result.sessionDate,
      bars_pulled: result.bars.length, bars_qualified: kept.length,
      scanned_stocks: result.tickers.length, qualified_stocks: new Set(kept.map((b) => b.ticker)).size,
    }); } catch { console.warn("::warning::Data saved, but the banner summary could not be refreshed; previous telemetry remains unchanged"); }
  }
  console.log(JSON.stringify({ ...summary, qualificationFailure, written: true, databaseMegabytes: Math.round(bytes / 1e6), intradayMegabytes: Math.round(intradayBytes / 1e6), storageAlert, ...stored,
    ...(coverage ? { audit: { session: result.sessionDate, intervals: `${coverage.coveredIntervals}/${coverage.expectedIntervals}`, recoveredBars: toWrite.length, ...coverage } } : {}) }, null, 2));
  const base = { mode: audit ? "after_close_audit" : result.mode, sessionDate: result.sessionDate, barsReceived: result.bars.length, barsSaved: toWrite.length };
  const failures = [
    coverage && !coverage.complete ? `Session incomplete: ${coverage.missingIntervals.length} of ${coverage.expectedIntervals} intervals have no provider bars; ${coverage.unsavedBars} retained bars not stored` : null,
    qualificationFailure,
  ].filter((reason): reason is string => reason !== null);
  if (failures.length) return { ...base, status: "failed", failure: failures.join("; ") };
  return { ...base, status: idle ? "skipped" : "success", failure: null };
}
