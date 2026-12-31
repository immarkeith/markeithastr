import type { SupabaseClient } from "@supabase/supabase-js";
import { easternDate, easternDateTimeToUtc } from "./calendar.js";
import type { MarketSession } from "./types.js";
export interface SelfCheck { checked_at: string; ok: boolean; issues: string[]; repairs: string[]; note: string }
const interval = 15 * 60_000;
export function expectedReferenceTimes(session: MarketSession, now: Date): string[] {
  const open = easternDateTimeToUtc(session.date, session.open).getTime();
  const close = easternDateTimeToUtc(session.date, session.close).getTime();
  const out: string[] = [];
  // Five-minute grace for the collector; never require an unfinished bar.
  for (let t = open; t < close && t + interval + 5 * 60_000 <= now.getTime(); t += interval) out.push(new Date(t).toISOString());
  return out;
}
export function missingReferenceTimes(expected: string[], actual: string[]): string[] {
  const saved = new Set(actual.map(t => new Date(t).toISOString()));
  return expected.filter(t => !saved.has(t));
}
export function resolvedReferenceTimes(before: string[], after: string[]): string[] {
  const remaining = new Set(after);
  return before.filter(t => !remaining.has(t));
}
export function sessionToCheck(calendar: MarketSession[], now: Date): MarketSession | undefined {
  // Before today's first interval is due, verify the prior trading session rather than reporting a false premarket problem.
  return calendar.filter(s => s.date <= easternDate(now) && expectedReferenceTimes(s, now).length > 0).at(-1);
}
interface ReferenceInspection { result: SelfCheck; missing: string[] | null }
async function inspectReference(db: SupabaseClient, now: Date): Promise<ReferenceInspection> {
  const issues: string[] = [];
  const result: SelfCheck = { checked_at: now.toISOString(), ok: false, issues, repairs: [], note: "Market reference coverage only; this is not a full-market or researcher integrity certification." };
  const unavailable = (reason: string): ReferenceInspection => { issues.push(reason); return { result, missing: null }; };
  const { data, error } = await db.from("collection_status").select("sessions").order("completed_at", { ascending: false }).limit(1);
  if (error || !data?.length) return unavailable("Exchange calendar or collection status could not be read.");
  const calendar = data[0]?.["sessions"] as MarketSession[] | undefined;
  const today = easternDate(now);
  if (!Array.isArray(calendar) || !calendar.length || calendar.at(-1)!.date < today) return unavailable("Exchange calendar coverage is unavailable.");
  const session = sessionToCheck(calendar, now);
  if (!session) return unavailable("No completed trading interval is available to verify.");
  const expected = expectedReferenceTimes(session, now);
  const { data: bars, error: barsError } = await db.from("intraday_bars_15m").select("bar_time").eq("ticker", "SPY").gte("bar_time", expected[0]!).lte("bar_time", expected.at(-1)!);
  if (barsError || !bars) return unavailable("Stored market reference prices could not be read.");
  const missing = missingReferenceTimes(expected, bars.map(b => String(b["bar_time"])));
  if (missing.length) issues.push(`${missing.length} completed market reference interval(s) missing for ${session.date}.`);
  result.ok = issues.length === 0;
  return { result, missing };
}
export async function inspectSelfCheck(db: SupabaseClient, now: Date): Promise<SelfCheck> {
  return (await inspectReference(db, now)).result;
}
/** A repair receipt needs a before/after comparison of the same due bar keys. */
export async function snapshotMissingReference(db: SupabaseClient, cutoff: Date): Promise<string[] | null> {
  try { return (await inspectReference(db, cutoff)).missing; } catch { return null; }
}
export async function verifyReferenceRepairs(db: SupabaseClient, cutoff: Date, before: string[] | null): Promise<string[]> {
  if (!before?.length) return [];
  const after = await snapshotMissingReference(db, cutoff);
  if (after === null) return [];
  const fixed = resolvedReferenceTimes(before, after);
  return fixed.length ? [`Recovered ${fixed.length} previously missing market reference interval(s), verified against stored prices.`] : [];
}
export async function isMarketOpen(db: SupabaseClient, now: Date): Promise<boolean> {
  const { data, error } = await db.from("collection_status").select("sessions").order("completed_at", { ascending: false }).limit(1);
  if (error || !data?.length) throw new Error("Calendar unavailable");
  const sessions = data[0]?.["sessions"] as MarketSession[] | undefined;
  if (!Array.isArray(sessions) || !sessions.length || sessions.at(-1)!.date < easternDate(now)) throw new Error("Calendar unavailable");
  const s = sessions.find(x => x.date === easternDate(now));
  return !!s && now >= easternDateTimeToUtc(s.date,s.open) && now < easternDateTimeToUtc(s.date,s.close);
}
export async function recordSelfCheck(db: SupabaseClient, now: Date, outcome?: { repairs: string[]; failed: boolean }): Promise<SelfCheck> {
  let result: SelfCheck;
  try { result = await inspectSelfCheck(db, now); }
  catch { result = { checked_at: now.toISOString(), ok: false, issues: ["Self-check could not verify stored evidence."], repairs: [], note: "Check unavailable." }; }
  if (outcome) {
    result.repairs.push(...outcome.repairs);
    if (outcome.failed) result.issues.push("Automatic collection or recovery did not complete successfully.");
    result.ok = result.issues.length === 0;
  }
  const { error } = await db.from("system_self_checks").insert(result);
  if (error) throw new Error("Self-check history could not be saved");
  return result;
}
