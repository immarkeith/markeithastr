import type { SupabaseClient } from "@supabase/supabase-js";
import { easternDateTimeToUtc } from "./calendar.js";
import type { MarketSession } from "./types.js";

export type AttemptSource = "intraday" | "audit" | "daily" | "archive";
export type AttemptStatus = "success" | "failed" | "skipped";
export interface CollectionAttempt {
  source: AttemptSource; trigger: string; scheduled_for: string | null; started_at: string; finished_at: string;
  status: AttemptStatus; mode: string | null; session_date: string | null;
  bars_received: number | null; bars_saved: number | null; failure_reason: string | null;
}
const QUARTER_MS = 900_000;

function matches(field: string, value: number): boolean {
  return field.split(",").some((part) => {
    const [range = "", stepText] = part.split("/"), step = stepText ? Number(stepText) : 1;
    const [low, high] = range === "*" ? [0, 59] : range.includes("-") ? range.split("-").map(Number) : [Number(range), stepText ? 59 : Number(range)];
    return Number.isInteger(step) && step > 0 && low !== undefined && high !== undefined && value >= low && value <= high && (value - low) % step === 0;
  });
}
/** The scheduler tick a run belongs to: the latest time at or before its start that the cron expression (UTC) matches. Manual runs have none. */
export function scheduledFor(cron: string | undefined, startedAt: Date): string | null {
  const fields = cron?.trim().split(/\s+/) ?? [];
  if (fields.length !== 5) return null;
  const [minute = "", hour = "", , , weekday = ""] = fields;
  const first = Math.floor(startedAt.getTime() / 60_000) * 60_000;
  for (let time = first; time > first - 86_400_000; time -= 60_000) {
    const at = new Date(time);
    if (matches(minute, at.getUTCMinutes()) && matches(hour, at.getUTCHours()) && (weekday === "*" || matches(weekday, at.getUTCDay()))) return at.toISOString();
  }
  return null;
}
/** One short line, no markup: enough to tell a provider refusal from a storage problem. */
export function failureReason(error: unknown): string {
  const text = error instanceof Error ? error.message : typeof error === "string" ? error : "Collection failed";
  return text.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 300) || "Collection failed";
}
/** Best effort by design: the attempt log must never stop or fail a collection. Returns whether the row was saved. */
export async function recordAttempt(db: SupabaseClient, attempt: CollectionAttempt): Promise<boolean> {
  try {
    const { error } = await db.from("collection_attempts").insert(attempt);
    if (error) { console.warn(`::warning::Collection attempt was not logged: ${error.message}`); return false; }
    return true;
  } catch (error) { console.warn(`::warning::Collection attempt was not logged: ${failureReason(error)}`); return false; }
}
/** The mode of a row written when a run starts. A run that is cut off never replaces it. */
export const STARTED_MODE = "started";
/**
 * Writes a row the moment a run starts and returns the function that completes it. A run cut off part way leaves the "started" row,
 * marked failed, so never started, cut off and failed stay three different things. Best effort, like recordAttempt.
 */
export async function beginAttempt(db: SupabaseClient, start: Pick<CollectionAttempt, "source" | "trigger" | "scheduled_for" | "started_at">, what: string): Promise<(end: Omit<CollectionAttempt, "source" | "trigger" | "scheduled_for" | "started_at">) => Promise<boolean>> {
  let id: number | null = null;
  try {
    const { data, error } = await db.from("collection_attempts").insert({ ...start, finished_at: start.started_at, status: "failed", mode: STARTED_MODE, session_date: null, bars_received: null, bars_saved: null, failure_reason: `${what} started; no finish was recorded` }).select("id").single();
    if (error) console.warn(`::warning::The start of this run was not logged: ${error.message}`);
    else id = (data as { id: number }).id;
  } catch (error) { console.warn(`::warning::The start of this run was not logged: ${failureReason(error)}`); }
  return async (end) => {
    if (id !== null) try {
      const { error } = await db.from("collection_attempts").update(end).eq("id", id);
      if (!error) return true;
      console.warn(`::warning::The finish of this run was not logged: ${error.message}`); return false;
    } catch (error) { console.warn(`::warning::The finish of this run was not logged: ${failureReason(error)}`); return false; }
    return recordAttempt(db, { ...start, ...end });
  };
}
/**
 * Expected fifteen-minute pulls for a session that have no logged attempt at all: the scheduler never started them.
 * A failed attempt is not a missed pull; it has a row and a reason. Pulls still inside their fifteen-minute window are not judged yet.
 */
export function missedPulls(session: MarketSession, attempts: Array<Pick<CollectionAttempt, "source" | "started_at">>, now: Date): string[] {
  const open = easternDateTimeToUtc(session.date, session.open).getTime(), close = easternDateTimeToUtc(session.date, session.close).getTime();
  const starts = attempts.filter((a) => a.source === "intraday").map((a) => Date.parse(a.started_at));
  const missed: string[] = [];
  for (let due = open + QUARTER_MS; due <= close; due += QUARTER_MS) {
    if (due + QUARTER_MS > now.getTime()) break;
    if (!starts.some((start) => start >= due && start < due + QUARTER_MS)) missed.push(new Date(due).toISOString());
  }
  return missed;
}
