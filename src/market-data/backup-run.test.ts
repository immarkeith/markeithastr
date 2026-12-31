import { describe, expect, it, vi } from "vitest";
import { runBackup, runLiveBackup, sessionsToCheck } from "./backup-run.js";
import type { AlpacaMarketDataClient } from "./alpaca.js";
import type { SupabaseClient } from "@supabase/supabase-js";

const day = (date: string, close = "16:00") => ({ date, open: "09:30", close });
const week = [day("2026-12-16"), day("2026-12-17"), day("2026-12-18"), day("2026-12-21"), day("2026-12-22")];

describe("Vercel backup trigger", () => {
  it("always checks the latest session and only earlier ones that are short of their intervals", () => {
    const stored = new Map([["2026-12-16", 26], ["2026-12-17", 26], ["2026-12-18", 0], ["2026-12-21", 25], ["2026-12-22", 26]]);
    expect(sessionsToCheck(week, stored, 5)).toEqual(["2026-12-22", "2026-12-21", "2026-12-18"]);
  });
  it("expects 14 intervals on an early close, so a complete half day is not pulled again", () => {
    const sessions = [day("2026-12-24", "13:00"), day("2026-12-28")];
    expect(sessionsToCheck(sessions, new Map([["2026-12-24", 14]]), 5)).toEqual(["2026-12-28"]);
    expect(sessionsToCheck(sessions, new Map([["2026-12-24", 13]]), 5)).toEqual(["2026-12-28", "2026-12-24"]);
  });
  function harness(counts: Record<string, number>) {
    const insert = vi.fn(async () => ({ error: null }));
    const db = { from: (table: string) => table === "collection_attempts" ? { insert } : { select: () => ({ eq: () => ({ gte: (_c: string, open: string) => ({ lt: async () => ({ count: counts[open.slice(0, 10)] ?? 0, error: null }) }) }) }) } } as unknown as SupabaseClient;
    const client = { getCalendar: async () => week } as unknown as AlpacaMarketDataClient;
    return { insert, db, client };
  }
  const ok = (sessionDate: string) => ({ status: "success" as const, mode: "after_close_audit", sessionDate, barsReceived: 100, barsSaved: 40, failure: null });
  it("still catches up daily prices when a fifteen-minute check fails, and logs every step", async () => {
    const { insert, db, client } = harness({ "2026-12-16": 26, "2026-12-17": 26, "2026-12-18": 26, "2026-12-21": 0, "2026-12-22": 0 });
    const audit = vi.fn(async (session: string) => { if (session === "2026-12-21") throw new Error("provider refused"); return ok(session); });
    const daily = vi.fn(async () => ({ newBars: 2600, unresolvedGaps: 0 }));
    const result = await runBackup(client, db, { now: new Date("2026-12-22T21:30:00Z"), trigger: "vercel-cron", deadlineMs: 60_000, steps: { audit, daily } });
    expect(audit.mock.calls.map((c) => c[0])).toEqual(["2026-12-22", "2026-12-21"]);
    expect(daily).toHaveBeenCalledOnce();
    expect(result.ok).toBe(false);
    expect(result.steps.map((s) => [s.step, s.session, s.status])).toEqual([["intraday-check", "2026-12-22", "success"], ["intraday-check", "2026-12-21", "failed"], ["daily", null, "success"]]);
    expect(insert).toHaveBeenCalledTimes(3);
    expect(insert.mock.calls.every((c) => (c as unknown as [{ trigger: string }])[0].trigger === "vercel-cron")).toBe(true);
  });
  it("starts no new step once its time allowance is spent", async () => {
    const { db, client } = harness({});
    const audit = vi.fn(async (session: string) => ok(session)), daily = vi.fn(async () => ({ newBars: 0, unresolvedGaps: 0 }));
    const result = await runBackup(client, db, { now: new Date("2026-12-22T21:30:00Z"), trigger: "vercel-cron", deadlineMs: -1, steps: { audit, daily } });
    expect(audit).not.toHaveBeenCalled(); expect(daily).not.toHaveBeenCalled();
    expect(result.steps.every((s) => s.status === "skipped")).toBe(true);
  });
});

describe("live backup pull", () => {
  function setup(done: number) {
    const collect = vi.fn(async () => ({ status: "success" as const, mode: "completed_interval_collection", sessionDate: "2026-12-22", barsReceived: 9, barsSaved: 4, failure: null })), since: string[] = [];
    const query = { eq: () => query, gte: (_c: string, time: string) => { since.push(time); return query; }, limit: async () => ({ data: Array.from({ length: done }, (_, id) => ({ id })), error: null }) };
    const db = { from: () => ({ select: () => query, insert: () => ({ select: () => ({ single: async () => ({ data: { id: 1 }, error: null }) }) }), update: () => ({ eq: async () => ({ error: null }) }) }) } as unknown as SupabaseClient;
    const client = { getCalendar: async (date: string) => week.filter((s) => s.date === date) } as unknown as AlpacaMarketDataClient;
    return { since, collect, run: (now: string) => runLiveBackup(client, db, { now: new Date(now), trigger: "vercel-timer", collect }) };
  }
  it("pulls when GitHub has not collected the current interval", async () => {
    const t = setup(0);
    expect(await t.run("2026-12-22T15:05:00Z")).toEqual({ status: "success", note: null, barsSaved: 4 });
    expect(t.since).toEqual(["2026-12-22T15:00:00.000Z"]);
  });
  it("leaves an interval GitHub already collected alone", async () => {
    const t = setup(1);
    expect((await t.run("2026-12-22T15:05:00Z")).status).toBe("skipped");
    expect(t.collect).not.toHaveBeenCalled();
  });
  it("does nothing on a holiday, before the first finished bar, or after the close", async () => {
    const t = setup(0);
    for (const now of ["2026-12-25T15:05:00Z", "2026-12-22T14:35:00Z", "2026-12-22T21:20:00Z"]) expect((await t.run(now)).status).toBe("skipped");
    expect(t.collect).not.toHaveBeenCalled();
  });
});
