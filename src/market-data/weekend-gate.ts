import { createHash } from "node:crypto";
import { addUtcDays, completedSessions, easternDate } from "./calendar.js";
import { failureReason, STARTED_MODE, type CollectionAttempt } from "./collection-attempts.js";
import type { SipFiles } from "./sip-market.js";
import type { MarketSession } from "./types.js";

/**
 * Saturday's order: audit, verify, back up, clean up. The audit leaves one verdict per trading week in private file storage, after its
 * full report was saved there and read back. Nothing stored is cleaned up while any week still lacks a passed verdict; copying to
 * Google Drive goes on, because a copy removes nothing.
 *   audits/<monday>.report.json   the full report
 *   audits/<monday>.json          the verdict, written last
 */
export type VerdictStatus = "passed" | "incomplete" | "failed";
export interface AuditVerdict {
  week: string; sessions: string[]; missing: Array<{ session: string; reason: string }>; status: VerdictStatus; reason: string | null;
  /** The week's qualified consolidated bars were copied to Google Drive and read back. */
  archived: boolean; reportSha256: string | null; checkedAt: string;
}
export interface CleanupDecision { allowed: boolean; reason: string }
export type Weeks = Map<string, string[]>;

export const mondayOf = (date: string) => addUtcDays(date, -((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7));
/** Trading weeks that are over (it is at least Saturday, Eastern), oldest first, by their Monday. Holiday weeks are simply shorter. */
export function finishedWeeks(sessions: readonly string[], now: Date): Weeks {
  const today = easternDate(now), weeks: Weeks = new Map();
  for (const s of [...sessions].sort()) { const monday = mondayOf(s); if (addUtcDays(monday, 5) <= today) weeks.set(monday, [...(weeks.get(monday) ?? []), s]); }
  return weeks;
}
const passed = (sessions: string[], v: AuditVerdict | undefined) => v?.status === "passed" && v.sessions.join() === sessions.join();
/** Weeks still owed a passed audit: the latest one, and every one since the first audit on record. A later pass never hides an earlier gap. */
export function weeksOwed(weeks: Weeks, verdicts: ReadonlyMap<string, AuditVerdict>): string[] {
  const latest = [...weeks.keys()].at(-1), first = [...verdicts.keys()].sort()[0];
  return [...weeks].filter(([monday, sessions]) => (monday === latest || (first !== undefined && monday >= first)) && !passed(sessions, verdicts.get(monday))).map(([monday]) => monday);
}
export function cleanupDecision(weeks: Weeks, verdicts: ReadonlyMap<string, AuditVerdict>): CleanupDecision {
  if (!weeks.size) return { allowed: false, reason: "No finished trading week is known, so nothing may be cleaned up" };
  const owed = weeksOwed(weeks, verdicts);
  if (!owed.length) return { allowed: true, reason: "Every finished week since the first audit has passed its audit" };
  return { allowed: false, reason: owed.map((monday) => {
    const v = verdicts.get(monday), days = v?.missing.map((m) => m.session).join(", ");
    return `Week of ${monday}: ${!v ? "the Saturday audit has not finished" : v.status === "incomplete" ? `the audit is missing ${days}` : v.status === "failed" ? `the audit failed (${v.reason ?? "no reason recorded"})` : "the audit covered different days than the exchange calendar"}`;
  }).join("; ") };
}

const path = (monday: string) => `audits/${monday}.json`, reportPath = (monday: string) => `audits/${monday}.report.json`;
const sha = (data: Buffer | string) => createHash("sha256").update(data).digest("hex");
export async function readVerdicts(files: SipFiles): Promise<Map<string, AuditVerdict>> {
  const out = new Map<string, AuditVerdict>();
  for (const { name } of await files.list("audits")) {
    if (!/^\d{4}-\d{2}-\d{2}\.json$/.test(name)) continue;
    const data = await files.read(`audits/${name}`);
    if (!data) throw new Error(`The saved audit result ${name} could not be read`);
    const v = JSON.parse(data.toString("utf8")) as AuditVerdict;
    out.set(v.week, v);
  }
  return out;
}
/** Report first, read back, verdict last. A rerun that goes wrong never replaces a verdict that already passed. */
export async function saveVerdict(files: SipFiles, verdict: Omit<AuditVerdict, "reportSha256">, report: string | null): Promise<AuditVerdict> {
  const existing = await files.read(path(verdict.week));
  if (existing && verdict.status !== "passed") { const old = JSON.parse(existing.toString("utf8")) as AuditVerdict; if (old.status === "passed") return old; }
  if (verdict.status === "passed" && report === null) throw new Error("An audit cannot pass without its report");
  let reportSha256: string | null = null;
  if (report !== null) {
    reportSha256 = sha(report);
    await files.write(reportPath(verdict.week), Buffer.from(report));
    const back = await files.read(reportPath(verdict.week));
    if (!back || sha(back) !== reportSha256) throw new Error("The audit report did not read back as written");
  }
  const saved: AuditVerdict = { ...verdict, reportSha256 };
  await files.write(path(verdict.week), Buffer.from(JSON.stringify(saved)));
  return saved;
}
type Calendar = { getCalendar(start: string, end: string): Promise<MarketSession[]> };
/** Starts on a Monday, so no week is cut short, and reaches back to the first audit on record, so an unfinished week never ages out. */
export function calendarStart(today: string, days: number, verdicts: ReadonlyMap<string, AuditVerdict>): string {
  return [mondayOf(addUtcDays(today, -days)), ...verdicts.keys()].sort()[0]!;
}
export async function loadWeeks(client: Calendar, now: Date, verdicts: ReadonlyMap<string, AuditVerdict>): Promise<Weeks> {
  const today = easternDate(now);
  return finishedWeeks(completedSessions(await client.getCalendar(calendarStart(today, 200, verdicts), today), now).map((s) => s.date), now);
}
/** Fails closed: when the audit results or the calendar cannot be read, nothing is cleaned up. */
export async function cleanupGate(client: Calendar, open: () => Promise<SipFiles>, now: Date): Promise<CleanupDecision> {
  try { const verdicts = await readVerdicts(await open()); return cleanupDecision(await loadWeeks(client, now, verdicts), verdicts); }
  catch (error) { return { allowed: false, reason: `The audit results could not be checked: ${failureReason(error)}` }; }
}

export const AUDIT_MODE = "screening_audit", BACKUP_MODE = "weekly_backup";
type Attempt = Pick<CollectionAttempt, "started_at" | "status" | "mode" | "failure_reason">;
/** A cut-off run keeps its "started" row, whose text begins with the name of the job. */
const attemptsOf = (attempts: Attempt[], mode: string, name: string) => attempts.filter((a) => a.mode === mode || (a.mode === STARTED_MODE && a.failure_reason?.startsWith(name))).sort((a, b) => Date.parse(b.started_at) - Date.parse(a.started_at));
export const AUDIT_NAME = "Saturday screening audit", BACKUP_NAME = "Weekly Google Drive backup";
/** Google Drive copies can be complete even when the audit deliberately holds cleanup. */
export const backupCopied = (attempts: Attempt[]) => attemptsOf(attempts, BACKUP_MODE, BACKUP_NAME).some((a) => a.status === "success");
/** The weekend's backup is fully finished only when it copied everything and its cleanup was not held. */
export const backupFinished = (attempts: Attempt[]) => attemptsOf(attempts, BACKUP_MODE, BACKUP_NAME).some((a) => a.status === "success" && !a.failure_reason);

export interface WeekendInput {
  weeks: Weeks; verdicts: ReadonlyMap<string, AuditVerdict>; attempts: Attempt[];
  /** Null when this run's Sunday preparation did not finish. */
  prep: { date: string; unfinished: string[] } | null;
  databaseBytes: number | null; warnBytes: number; stopBytes: number; freeDriveMegabytes: number | null; problems: string[];
}
/** Sunday's one plain-language summary of the weekend's work. */
export function weekendReport(o: WeekendInput) {
  const done: string[] = [], unfinished: string[] = [], [week, sessions = []] = [...o.weeks].at(-1) ?? [];
  const verdict = week ? o.verdicts.get(week) : undefined, gate = cleanupDecision(o.weeks, o.verdicts);
  if (week && passed(sessions, verdict)) done.push(`Audit: all ${sessions.length} trading days of the week of ${week} were checked.`);
  if (!gate.allowed) unfinished.push(`Audit: ${gate.reason}.`);
  const backup = attemptsOf(o.attempts, BACKUP_MODE, BACKUP_NAME)[0];
  if (backupCopied(o.attempts)) done.push("Backup: Google Drive copies were made and checked.");
  else unfinished.push(`Backup: ${!backup ? "it never started this weekend." : backup.mode === STARTED_MODE ? "it started but was cut off." : `it did not finish. ${backup.failure_reason ?? "No reason was recorded."}`}`);
  if (!gate.allowed) unfinished.push(`Cleanup: held. ${gate.reason}. Nothing is cleaned up until this is fixed.`);
  else if (backupFinished(o.attempts)) done.push("Cleanup: eligible; the backup finished without holding it.");
  else if (backup?.status === "success" && backup.failure_reason) unfinished.push(`Cleanup: held. ${backup.failure_reason}`);
  else unfinished.push("Cleanup: not confirmed because the Google Drive backup did not finish.");
  if (!o.prep) unfinished.push("Researchers: Sunday's preparation did not finish.");
  else { done.push(`Researchers: the weekend review is saved through ${o.prep.date}.`); unfinished.push(...o.prep.unfinished.map((u) => `Researchers: ${u}`)); }
  const mb = (n: number) => Math.round(n / 1e6);
  if (o.databaseBytes === null) unfinished.push("Storage: the database size could not be read.");
  else if (o.databaseBytes >= o.warnBytes) unfinished.push(`Storage: the database is ${mb(o.databaseBytes)} MB, past the ${mb(o.warnBytes)} MB warning. Saving stops at ${mb(o.stopBytes)} MB. The 30-day window is not shortened.`);
  else done.push(`Storage: the database is ${mb(o.databaseBytes)} MB; the warning is at ${mb(o.warnBytes)} MB and saving stops at ${mb(o.stopBytes)} MB.`);
  if (o.freeDriveMegabytes !== null) done.push(`Google Drive: ${o.freeDriveMegabytes} MB free.`);
  unfinished.push(...o.problems);
  return { week: week ?? null, sessions, finished: unfinished.length === 0, done, unfinished };
}
