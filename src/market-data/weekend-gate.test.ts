import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { localSipFiles } from "./sip-market.js";
import { BACKUP_NAME, backupCopied, backupFinished, cleanupDecision, cleanupGate, finishedWeeks, readVerdicts, saveVerdict, weekendReport, weeksOwed, type AuditVerdict } from "./weekend-gate.js";

let dir: string;
beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), "astr-gate-")); });
afterEach(async () => { await rm(dir, { recursive: true, force: true }); });
const A = ["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24"], B = ["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31"], SATURDAY = new Date("2027-01-02T12:00:00Z");
const verdict = (week: string, sessions: string[], more: Partial<AuditVerdict> = {}): AuditVerdict => ({ week, sessions, missing: [], status: "passed", reason: null, archived: true, reportSha256: "x", checkedAt: SATURDAY.toISOString(), ...more });
const map = (...v: AuditVerdict[]) => new Map(v.map((x) => [x.week, x]));
const weeks = finishedWeeks([...A, ...B], SATURDAY);

describe("audit before cleanup", () => {
  it("counts a week only once its Saturday starts in Eastern time", () => {
    expect([...weeks]).toEqual([["2026-12-21", A], ["2026-12-28", B]]);
    expect([...finishedWeeks([...A, ...B], new Date("2027-01-02T04:59:00Z")).keys()]).toEqual(["2026-12-21"]);
  });
  it("holds cleanup with no audit, a failed audit, a missing day or a day the audit did not know about", () => {
    expect(cleanupDecision(weeks, map()).reason).toContain("has not finished");
    expect(cleanupDecision(weeks, map(verdict("2026-12-28", B, { status: "failed", reason: "no prices" }))).reason).toContain("no prices");
    expect(cleanupDecision(weeks, map(verdict("2026-12-28", B, { status: "incomplete", missing: [{ session: "2026-12-30", reason: "refused" }] }))).reason).toContain("2026-12-30");
    expect(cleanupDecision(weeks, map(verdict("2026-12-28", B.slice(0, 3)))).allowed).toBe(false);
    expect(cleanupDecision(new Map(), map()).allowed).toBe(false);
    expect(cleanupDecision(weeks, map(verdict("2026-12-28", B))).allowed).toBe(true);
  });
  it("keeps holding for an earlier incomplete or skipped week even after a later week passes", () => {
    const incomplete = verdict("2026-12-21", A, { status: "incomplete", missing: [{ session: A[1]!, reason: "refused" }] });
    expect(weeksOwed(weeks, map(incomplete, verdict("2026-12-28", B)))).toEqual(["2026-12-21"]);
    expect(cleanupDecision(weeks, map(incomplete, verdict("2026-12-28", B))).allowed).toBe(false);
    const three = new Map([["2026-12-14", ["2026-12-14"]], ...weeks]);
    expect(weeksOwed(three, map(verdict("2026-12-14", ["2026-12-14"]), verdict("2026-12-28", B)))).toEqual(["2026-12-21"]);
  });
  it("saves the report before the verdict and never lets a failed rerun undo a pass", async () => {
    const files = localSipFiles(dir), { reportSha256: _sha, ...pass } = verdict("2026-12-28", B);
    await expect(saveVerdict(files, pass, null)).rejects.toThrow("without its report");
    const lost = { ...files, read: async (p: string) => p.endsWith("report.json") ? null : files.read(p) };
    await expect(saveVerdict(lost, pass, "{}")).rejects.toThrow("did not read back"); expect((await readVerdicts(files)).size).toBe(0);
    await saveVerdict(files, pass, "{}");
    await saveVerdict(files, { ...pass, status: "failed", reason: "network" }, null);
    expect((await readVerdicts(files)).get("2026-12-28")?.status).toBe("passed");
  });
  it("still allows cleanup after a year of passed weeks, and still holds for a gap that old", async () => {
    const files = localSipFiles(dir), all: string[] = [], now = new Date("2028-01-01T12:00:00Z");
    for (let t = Date.parse("2026-12-28T00:00:00Z"); t < Date.parse("2028-01-01T00:00:00Z"); t += 86_400_000) if (![0, 6].includes(new Date(t).getUTCDay())) all.push(new Date(t).toISOString().slice(0, 10));
    const calendar = { getCalendar: async (from: string, to: string) => all.filter((d) => d >= from && d <= to).map((date) => ({ date, open: "09:30", close: "16:00" })) };
    const { reportSha256: _sha, ...base } = verdict("", []);
    for (const [week, sessions] of finishedWeeks(all, now)) await saveVerdict(files, { ...base, week, sessions, status: "passed" }, "{}");
    expect((await cleanupGate(calendar, async () => files, now)).allowed).toBe(true);
    await rm(join(dir, "audits/2027-01-04.json"));
    expect((await cleanupGate(calendar, async () => files, now)).reason).toContain("2027-01-04");
  });
  it("holds cleanup when the audit results cannot be read", async () => {
    const calendar = { getCalendar: async () => B.map((date) => ({ date, open: "09:30", close: "16:00" })) };
    expect(await cleanupGate(calendar, async () => { throw new Error("storage is down"); }, SATURDAY)).toEqual({ allowed: false, reason: expect.stringContaining("storage is down") });
  });
});

describe("weekend summary", () => {
  const at = { started_at: "2027-01-02T12:30:00Z" }, success = { ...at, status: "success" as const, mode: "weekly_backup", failure_reason: null };
  const input = { weeks, verdicts: map(verdict("2026-12-28", B)), attempts: [success], prep: { date: "2026-12-31", unfinished: [] }, databaseBytes: 230e6, warnBytes: 350e6, stopBytes: 430e6, freeDriveMegabytes: 9000, problems: [] };
  it("is finished only when the audit, backup and review all are", () => {
    expect(weekendReport(input)).toMatchObject({ finished: true, unfinished: [] });
    expect(weekendReport({ ...input, prep: null }).finished).toBe(false);
    expect(weekendReport({ ...input, verdicts: map() }).finished).toBe(false);
    expect(weekendReport({ ...input, databaseBytes: 351e6 }).unfinished[0]).toContain("350 MB warning");
  });
  it("tells never started, cut off, failed and held cleanup apart", () => {
    const say = (attempts: typeof input.attempts | object[]) => weekendReport({ ...input, attempts: attempts as typeof input.attempts }).unfinished.join();
    expect(say([])).toContain("never started");
    expect(say([{ ...at, status: "failed", mode: "started", failure_reason: `${BACKUP_NAME} started; no finish was recorded` }])).toContain("cut off");
    expect(say([{ ...success, status: "failed", failure_reason: "Drive refused" }])).toContain("Drive refused");
    const held = { ...success, failure_reason: "Cleanup held: audit incomplete" };
    expect(say([held])).toContain("Cleanup: held"); expect(backupCopied([held])).toBe(true); expect(backupFinished([held])).toBe(false); expect(backupFinished([held, success])).toBe(true);
    const report = weekendReport({ ...input, attempts: [held] });
    expect(report.done).toContain("Backup: Google Drive copies were made and checked.");
    expect(report.unfinished.join()).toContain("Cleanup: held");
    expect(report.unfinished.join()).not.toContain("Backup: copies were made");
  });
});
