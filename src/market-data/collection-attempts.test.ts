import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { failureReason, missedPulls, recordAttempt, scheduledFor, type CollectionAttempt } from "./collection-attempts.js";

const session = { date: "2026-12-22", open: "09:30", close: "16:00" };
const attempt: CollectionAttempt = { source: "intraday", trigger: "schedule", scheduled_for: "2026-12-22T14:47:00.000Z", started_at: "2026-12-22T14:52:10.000Z", finished_at: "2026-12-22T14:53:00.000Z",
  status: "success", mode: "completed_interval_collection", session_date: "2026-12-22", bars_received: 2100, bars_saved: 1500, failure_reason: null };

describe("collection attempt log", () => {
  it("finds the scheduler tick a delayed run belongs to", () => {
    expect(scheduledFor("2,17,32,47 13-21 * * 1-5", new Date("2026-12-22T14:52:10Z"))).toBe("2026-12-22T14:47:00.000Z");
    expect(scheduledFor("30 22 * * 1-5", new Date("2026-12-22T22:41:00Z"))).toBe("2026-12-22T22:30:00.000Z");
  });
  it("has no scheduled time for manual runs", () => { expect(scheduledFor(undefined, new Date("2026-12-22T14:52:10Z"))).toBeNull(); expect(scheduledFor("", new Date())).toBeNull(); });
  it("keeps failure reasons short and free of markup", () => {
    expect(failureReason(new Error('Alpaca request failed (403): {"message":"subscription does not permit querying recent SIP data"}'))).toContain("403");
    expect(failureReason(new Error(`<html><h1>401</h1>${"x".repeat(900)}</html>`)).length).toBeLessThanOrEqual(300);
  });
  it("never lets a logging failure stop collection", async () => {
    const missing = { from: () => ({ insert: vi.fn().mockResolvedValue({ error: { message: "relation does not exist" } }) }) } as unknown as SupabaseClient;
    const broken = { from: () => { throw new Error("network down"); } } as unknown as SupabaseClient;
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    await expect(recordAttempt(missing, attempt)).resolves.toBe(false);
    await expect(recordAttempt(broken, attempt)).resolves.toBe(false);
  });
  it("separates a pull that never started from one that started and failed", () => {
    const attempts = [{ source: "intraday" as const, started_at: "2026-12-22T14:47:30Z" }, { source: "intraday" as const, started_at: "2026-12-22T15:20:00Z" }];
    // 9:45 pull ran, 10:00 never started, 10:15 ran (even if it failed), 10:30 still inside its window.
    expect(missedPulls(session, attempts, new Date("2026-12-22T15:40:00Z"))).toEqual(["2026-12-22T15:00:00.000Z"]);
  });
  it("expects 26 pulls on a regular day and 14 on an early close", () => {
    expect(missedPulls(session, [], new Date("2026-12-23T00:00:00Z"))).toHaveLength(26);
    expect(missedPulls({ date: "2026-12-24", open: "09:30", close: "13:00" }, [], new Date("2026-12-25T00:00:00Z"))).toHaveLength(14);
  });
});
