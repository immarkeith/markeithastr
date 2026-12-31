import type { SupabaseClient } from "@supabase/supabase-js";
import type { AlpacaMarketDataClient } from "./alpaca.js";
import { addUtcDays, completedSessions, easternDate, easternDateTimeToUtc } from "./calendar.js";
import { beginAttempt, failureReason, recordAttempt } from "./collection-attempts.js";
import { CORE_MARKET_TICKERS, DETAIL_MS } from "./intraday.js";
import type { IntradayOutcome } from "./intraday-run.js";
import type { MarketSession } from "./types.js";

export interface BackupStep { step: "intraday-check" | "daily"; session: string | null; status: "success" | "failed" | "skipped"; barsSaved: number | null; note: string | null }
export interface BackupOptions {
  now: Date; trigger: string;
  /** No new step starts after this much time, so the host's time limit never cuts a write short. */
  deadlineMs: number; lookbackSessions?: number;
  /** Injected in tests; the real steps are loaded on demand. */
  steps?: { audit(session: string): Promise<IntradayOutcome>; daily(): Promise<{ newBars: number; unresolvedGaps: number }> };
}
/**
 * Which completed sessions the backup checks: always the latest, plus any of the few before it whose market reference (SPY)
 * has fewer stored fifteen-minute bars than the session has intervals. A fully collected earlier day is not pulled again.
 */
export function sessionsToCheck(completed: MarketSession[], storedReferenceBars: Map<string, number>, lookback: number): string[] {
  const recent = completed.slice(-lookback), latest = recent.at(-1);
  if (!latest) return [];
  const short = recent.slice(0, -1).filter((s) => {
    const expected = Math.round((easternDateTimeToUtc(s.date, s.close).getTime() - easternDateTimeToUtc(s.date, s.open).getTime()) / DETAIL_MS);
    return (storedReferenceBars.get(s.date) ?? 0) < expected;
  }).map((s) => s.date);
  // Newest first: today's session matters most if time runs out.
  return [latest.date, ...short.reverse()];
}
async function referenceCounts(db: SupabaseClient, sessions: MarketSession[]): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  for (const s of sessions) {
    const { count, error } = await db.from("intraday_bars_15m").select("bar_time", { count: "exact", head: true }).eq("ticker", "SPY")
      .gte("bar_time", easternDateTimeToUtc(s.date, s.open).toISOString()).lt("bar_time", easternDateTimeToUtc(s.date, s.close).toISOString());
    if (error) throw new Error(`Cannot read stored coverage: ${error.message}`);
    counts.set(s.date, count ?? 0);
  }
  return counts;
}
/**
 * Independent backup: checks recent sessions for missing fifteen-minute bars, then catches daily closing prices up from the last
 * stored session. Each step is isolated, so one failing never blocks the other, and each leaves a row in the attempt log.
 */
export async function runBackup(client: AlpacaMarketDataClient, db: SupabaseClient, options: BackupOptions): Promise<{ ok: boolean; steps: BackupStep[] }> {
  const began = Date.now(), steps: BackupStep[] = [], lookback = options.lookbackSessions ?? 5;
  const timeLeft = () => Date.now() - began < options.deadlineMs;
  const log = (source: "audit" | "daily", started: Date, step: BackupStep, mode: string, received: number | null) => recordAttempt(db, {
    source, trigger: options.trigger, scheduled_for: null, started_at: started.toISOString(), finished_at: new Date().toISOString(), status: step.status, mode,
    session_date: step.session, bars_received: received, bars_saved: step.barsSaved, failure_reason: step.status === "failed" ? step.note : null });
  const run = options.steps ?? {
    audit: async (session: string) => (await import("./intraday-run.js")).runIntraday({ now: options.now, client, write: true, audit: true, session, automatic: { market: [...CORE_MARKET_TICKERS] } }),
    daily: async () => {
      const [{ runCatchUp }, { loadCollectionHolds }, { openHistory, archiveAwareStore }, { SupabaseMarketDataStore }] = await Promise.all([
        import("./catch-up.js"), import("./collection-holds.js"), import("./history.js"), import("./supabase-store.js")]);
      const history = await openHistory({ includeDatabase: false });
      return runCatchUp(client, archiveAwareStore(new SupabaseMarketDataStore(), history), { mode: "daily", archiveLastDate: history.lastDate, approvalHolds: await loadCollectionHolds() });
    },
  };
  let dates: string[] = [];
  try {
    const today = easternDate(options.now);
    const completed = completedSessions(await client.getCalendar(addUtcDays(today, -14), today), options.now);
    dates = sessionsToCheck(completed, await referenceCounts(db, completed.slice(-lookback)), lookback);
  } catch (error) { steps.push({ step: "intraday-check", session: null, status: "failed", barsSaved: null, note: failureReason(error) }); }
  for (const session of dates) {
    const started = new Date();
    let step: BackupStep, received: number | null = null;
    if (!timeLeft()) step = { step: "intraday-check", session, status: "skipped", barsSaved: null, note: "Out of time; left for the next run" };
    else try {
      const outcome = await run.audit(session);
      received = outcome.barsReceived;
      step = { step: "intraday-check", session, status: outcome.status, barsSaved: outcome.barsSaved, note: outcome.failure };
    } catch (error) { step = { step: "intraday-check", session, status: "failed", barsSaved: null, note: failureReason(error) }; }
    steps.push(step);
    await log("audit", started, step, "backup_after_close_audit", received);
  }
  const started = new Date();
  let daily: BackupStep;
  if (!timeLeft()) daily = { step: "daily", session: null, status: "skipped", barsSaved: null, note: "Out of time; left for the next run" };
  else try {
    const result = await run.daily();
    daily = result.unresolvedGaps > 0 ? { step: "daily", session: null, status: "failed", barsSaved: result.newBars, note: "Unresolved gaps remain after the daily sync" }
      : { step: "daily", session: null, status: "success", barsSaved: result.newBars, note: null };
  } catch (error) { daily = { step: "daily", session: null, status: "failed", barsSaved: null, note: failureReason(error) }; }
  steps.push(daily);
  await log("daily", started, daily, "backup_daily", null);
  return { ok: steps.every((s) => s.status === "success"), steps };
}

export interface LiveBackup { status: "success" | "failed" | "skipped"; note: string | null; barsSaved: number }
/** Start of the fifteen-minute window the clock is in now. */
const windowStart = (now: Date) => new Date(Math.floor(now.getTime() / DETAIL_MS) * DETAIL_MS);
/**
 * One live fifteen-minute pull from an independent timer. GitHub stays the collector: this does nothing when a pull has already
 * finished in the current window, and otherwise runs the same collection code, which saves every completed bar of the day still missing.
 */
export async function runLiveBackup(client: AlpacaMarketDataClient, db: SupabaseClient, options: { now: Date; trigger: string; collect?: () => Promise<IntradayOutcome> }): Promise<LiveBackup> {
  const { now, trigger } = options, today = easternDate(now), session = (await client.getCalendar(today, today)).find((s) => s.date === today);
  if (!session) return { status: "skipped", note: "No trading session today", barsSaved: 0 };
  const first = easternDateTimeToUtc(session.date, session.open).getTime() + DETAIL_MS, last = easternDateTimeToUtc(session.date, session.close).getTime() + DETAIL_MS;
  if (now.getTime() < first || now.getTime() >= last) return { status: "skipped", note: "Outside the session's pull times", barsSaved: 0 };
  const { data, error } = await db.from("collection_attempts").select("id").eq("source", "intraday").eq("status", "success").gte("started_at", windowStart(now).toISOString()).limit(1);
  // An unreadable log means pulling again, which only adds what is missing.
  if (!error && data.length) return { status: "skipped", note: "This interval was already collected", barsSaved: 0 };
  const finish = await beginAttempt(db, { source: "intraday", trigger, scheduled_for: null, started_at: now.toISOString() }, "Backup fifteen-minute collection");
  let outcome: IntradayOutcome;
  try { outcome = await (options.collect ?? (async () => (await import("./intraday-run.js")).runIntraday({ now, client, write: true, automatic: { market: [...CORE_MARKET_TICKERS] } })))(); }
  catch (failure) { outcome = { status: "failed", mode: "error", sessionDate: today, barsReceived: 0, barsSaved: 0, failure: failureReason(failure) }; }
  await finish({ finished_at: new Date().toISOString(), status: outcome.status, mode: outcome.mode, session_date: outcome.sessionDate, bars_received: outcome.barsReceived, bars_saved: outcome.barsSaved, failure_reason: outcome.failure });
  return { status: outcome.status, note: outcome.failure, barsSaved: outcome.barsSaved };
}
