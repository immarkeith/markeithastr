import type { SupabaseClient } from "@supabase/supabase-js";
import type { AlpacaMarketDataClient } from "./alpaca.js";
import { addUtcDays, completedSessions, easternDate, easternDateTimeToUtc } from "./calendar.js";
import { failureReason, recordAttempt } from "./collection-attempts.js";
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
