import { expect, it } from "vitest";
import type { DailyColumns } from "./retention-screen.js";
import { auditScreening } from "./screening-audit.js";
import type { IntradayBar } from "./types.js";

const dates = Array.from({ length: 30 }, (_, i) => `2026-11-${String(i + 1).padStart(2, "0")}`), session = dates.at(-1)!;
/** Flat at 10 with 1,000,000 shares a day; `close` on the audited session. */
const daily = (close: number): DailyColumns => ({ o: dates.map(() => 10), h: dates.map(() => 10), l: dates.map(() => 10), c: dates.map((_, i) => i === 29 ? close : 10), v: dates.map(() => 1_000_000) });
const bars = (ticker: string, closes: number[], volume: number): IntradayBar[] => closes.map((close, i) => ({ ticker, bar_time: new Date(Date.parse(`${session}T14:30:00Z`) + i * 900_000).toISOString(), open: i ? closes[i - 1]! : 10, high: close, low: 10, close, volume }));

it("separates confirmed, live-only and missed picks, judging each from its own time and leaving the live record alone", async () => {
  const live = [{ session_date: session, ticker: "GOOD", qualified_at: `${session}T14:47:00Z`, reasons: ["popular"] }, { session_date: session, ticker: "WRONG", qualified_at: `${session}T14:47:00Z`, reasons: ["short-term"] },
    { session_date: session, ticker: "AUTO", qualified_at: `${session}T14:47:00Z`, reasons: ["byob"] }], before = JSON.stringify(live);
  const all = [...bars("GOOD", [10.5, 11], 2_000_000), ...bars("MISS", [10.5, 10.6], 2_000_000), ...bars("OUTSIDE", [10.5, 10.6], 2_000_000), ...bars("WRONG", [10, 9.9], 10), ...bars("AUTO", [10, 10], 10), ...bars("SPY", [10, 10], 10)];
  const { report, keep } = await auditScreening({ sessions: [session], dates, live, scanned: new Set(["GOOD", "MISS", "WRONG", "AUTO"]), bars: async () => all,
    daily: new Map([["SPY", daily(10)], ["GOOD", daily(11)], ["MISS", daily(10.6)], ["OUTSIDE", daily(10.6)], ["WRONG", daily(9.9)], ["AUTO", daily(10)]]) });
  // Bought after the first bar: 10.5 to 11, not the full day's 10%.
  expect(report.pickedLiveAndConfirmed).toMatchObject({ count: 1, averageToClosePct: 4.762 });
  expect(report.pickedLiveNotConfirmed).toMatchObject({ count: 1, averageToClosePct: -1 });
  expect(report.missedWhileScanned.count).toBe(1);
  expect(report.missedOutsideLiveScan.count).toBe(1);
  expect([...keep].sort()).toEqual(["AUTO", "GOOD", "MISS", "OUTSIDE", "WRONG"]);
  expect(JSON.stringify(live)).toBe(before);
  const unrecorded = await auditScreening({ sessions: [session], dates, live: [], scanned: new Set(["GOOD"]), bars: async () => all, daily: new Map([["SPY", daily(10)], ["GOOD", daily(11)]]) });
  // No live record for the day: nothing may be called missed.
  expect(unrecorded.report.missedWhileScanned.count).toBe(0);
});
