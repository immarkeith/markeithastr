import { describe, expect, it } from "vitest";
import { buildMarket, type BarRow } from "./market";
import { addUtcMonths, runSwingReplay, type SwingBase, type SwingRules } from "./engine";
import { ceScore } from "./consumer-entertainment/ce";
import { byobCheckpoint, byobScore } from "./byob/byob";
import { LONG_TERM_V1, longTermScore } from "./long-term/long-term";
import { popularCheckpoint, popularEntryScore, popularExitScore } from "./popular/popular";
import { day2dayScore, runDay2DayReplay } from "./day-2-day/day2day";

function dates(n: number): string[] {
  const out: string[] = [];
  const d = new Date("2024-01-01T00:00:00Z");
  while (out.length < n) { if (d.getUTCDay() % 6 !== 0) out.push(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() + 1); }
  return out;
}
const flat = (ticker: string, bar_date: string, price = 100, volume = 100_000): BarRow => ({ ticker, bar_date, open: price, high: price + 0.1, low: price - 0.1, close: price, volume });
const none = { n: 0, wins: 0, winSessions: 0 };

describe("official weights with unavailable factors left out", () => {
  it("Consumer & Entertainment: only trend, volume and risk are scored, over 0.45", () => {
    expect(ceScore({ D: null, C: null, T: 80, V: 60, E: null, R: 40 })).toBeCloseTo((0.20 * 80 + 0.15 * 60 + 0.10 * 40) / 0.45);
    expect(ceScore({ D: 50, C: 50, T: 80, V: 60, E: 50, R: 40 })).toBeCloseTo(10 + 10 + 16 + 9 + 7.5 + 4);
  });
  it("BYOB: 0.25H + 0.15T + 0.10V + 0.10R over 0.60, and over 0.35 before the stock has history", () => {
    expect(byobScore({ H: 100, F: null, T: 60, V: 40, N: null, R: 80, I: null })).toBeCloseTo((25 + 9 + 4 + 8) / 0.60);
    expect(byobScore({ H: null, F: null, T: 60, V: 40, N: null, R: 80, I: null })).toBeCloseTo((9 + 4 + 8) / 0.35);
  });
  it("Day-2-Day: news is left out and own history only counts once it exists", () => {
    expect(day2dayScore({ M: 80, V: 60, H: 50, N: null, P: 40, O: 100, C: 100 })).toBeCloseTo((20 + 12 + 10 + 4 + 5 + 5) / 0.85);
    expect(day2dayScore({ M: 80, V: 60, H: null, N: null, P: 40, O: 100, C: 100 })).toBeCloseTo((20 + 12 + 4 + 5 + 5) / 0.65);
  });
  it("Popular: entry and exit evidence are two separate scores", () => {
    expect(popularEntryScore({ popularity: 100, price: 50, history: null, supporting: 50 })).toBeCloseTo((20 + 10 + 5) / 0.5);
    expect(popularEntryScore({ popularity: 100, price: 50, history: 0, supporting: 50 })).toBeCloseTo((20 + 10 + 5) / 0.6);
    expect(popularExitScore(100, 0)).toBe(50);
  });
  it("Long-Term: trend consistency and resilience are averaged without weights", () => {
    expect(longTermScore(90, 50)).toBe(70);
  });
});

describe("suggested holds", () => {
  it("Popular starts at 3 calendar weeks and then follows only its own finished winners", () => {
    expect(popularCheckpoint(none, { n: 19, wins: 10, winSessions: 80 })).toEqual({ calendarDays: 21 });
    expect(popularCheckpoint(none, { n: 20, wins: 10, winSessions: 80 })).toEqual({ sessions: 8 });
  });
  it("BYOB learns each stock's hold from its own finished winners, then from all of its stocks, then the starting value", () => {
    expect(byobCheckpoint({ n: 4, wins: 3, winSessions: 30 }, { n: 50, wins: 20, winSessions: 400 })).toEqual({ sessions: 10 });
    expect(byobCheckpoint({ n: 2, wins: 2, winSessions: 30 }, { n: 50, wins: 20, winSessions: 400 })).toEqual({ sessions: 20 });
    expect(byobCheckpoint(none, { n: 6, wins: 4, winSessions: 40 })).toEqual({ calendarDays: 14 });
  });
  it("Long-Term uses 3 calendar months by the calendar, not 90 days", () => {
    expect(LONG_TERM_V1.checkpoint(none, none)).toEqual({ calendarMonths: 3 });
    expect(addUtcMonths("2024-11-30", 3)).toBe("2025-02-28");
    expect(addUtcMonths("2024-01-15", 3)).toBe("2024-04-15");
  });
});

describe("shared swing replay", () => {
  const toy = (extra: Partial<SwingRules<SwingBase>>): SwingRules<SwingBase> => ({
    key: "toy", version: "toy", marketTicker: "SPY", universe: ["ABC"], warmupSessions: 30, slippagePerSide: 0.0005, splitLookbackSessions: 20,
    initialStopAtr: 2, extensionStopAtr: 1, breakevenLock: 1.001,
    prepare: (base) => base, signal: (_c, _ti, si) => (si === 40 ? 100 : "no"), checkpoint: () => ({ sessions: 3 }), healthy: () => true, ...extra,
  });
  const ds = dates(50);
  const rows = ds.flatMap((d, i) => [flat("SPY", d), flat("ABC", d, 10 + Math.max(0, i - 40) * 0.2), flat("ZZZ", d, 5)]);
  const market = buildMarket(rows, "SPY", ds.at(-1)!);

  it("keeps a healthy trade past its checkpoint with no maximum hold and only trades its own universe", () => {
    const { trades } = runSwingReplay(market, toy({}));
    expect(trades).toHaveLength(1);
    const t = trades[0]!;
    expect(t.ticker).toBe("ABC"); expect(t.entryDate).toBe(ds[41]); expect(t.checkpointDate).toBe(ds[43]);
    expect(t.extended).toBe(true); expect(t.status).toBe("open"); expect(t.sessions).toBe(9);
  });
  it("passes the full qualification score to listen-only decisions", () => {
    const scores: Array<number | undefined> = [];
    runSwingReplay(market, toy({}), (decision) => { if (decision.qualified) scores.push(decision.score); });
    expect(scores).toEqual([100]);
  });
  it("sells at the next open when the checkpoint finds the trade unhealthy", () => {
    const t = runSwingReplay(market, toy({ healthy: () => false })).trades[0]!;
    expect(t.exitReason).toBe("checkpoint_momentum_not_healthy"); expect(t.exitDate).toBe(ds[44]); expect(t.extended).toBe(false);
  });
  it("sells at the next open on separate exit evidence, before any checkpoint", () => {
    const t = runSwingReplay(market, toy({ checkpoint: () => ({ calendarMonths: 3 }), exitSignal: (_c, _ti, k) => (k === 42 ? "faded" : null) })).trades[0]!;
    expect(t.exitReason).toBe("faded"); expect(t.exitDate).toBe(ds[43]); expect(t.checkpointDate).toBeNull();
  });
});

describe("Day-2-Day", () => {
  function run(entry: Partial<BarRow>) {
    const ds = dates(42);
    const rows: BarRow[] = ds.map((d) => flat("SPY", d));
    for (let i = 0; i < 40; i++) rows.push(flat("ABC", ds[i]!, 10));
    rows.push({ ticker: "ABC", bar_date: ds[40]!, open: 10, high: 10.9, low: 10, close: 10.8, volume: 400_000 });
    rows.push({ ticker: "ABC", bar_date: ds[41]!, open: 11, high: 11.4, low: 10.95, close: 11.3, volume: 100_000, ...entry });
    return { ds, trades: runDay2DayReplay(buildMarket(rows, "SPY", ds[41]!)).trades };
  }
  it("buys at the open and sells at that same session's close", () => {
    const { ds, trades } = run({});
    expect(trades).toHaveLength(1);
    const t = trades[0]!;
    expect(t.entryDate).toBe(ds[41]); expect(t.exitDate).toBe(ds[41]); expect(t.entryPrice).toBe(11); expect(t.exitPrice).toBe(11.3);
    expect(t.exitReason).toBe("session_close"); expect(t.sessions).toBe(1);
  });
  it("takes the stop whenever the day's low reached it, even if the close recovered", () => {
    const t = run({ low: 10.2 }).trades[0]!;
    expect(t.exitReason).toBe("intraday_stop_assumed_hit"); expect(t.exitPrice).toBe(t.initialStop); expect(t.exitDate).toBe(t.entryDate);
    expect(t.netReturn).toBeLessThan(0);
  });
});
