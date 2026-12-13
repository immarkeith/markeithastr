import { describe, expect, it } from "vitest";
import { buildMarket, type BarRow } from "./market";
import { marketAbove, rsi14 } from "./indicators";
import { segmentStats } from "./segments";
import type { ResearchTrade } from "./curve";
import { byobScore } from "./byob/byob";
import { BYOB_V2, smoothedHistory } from "./byob/v2";
import { LONG_TERM_V1 } from "./long-term/long-term";
import { LONG_TERM_V2 } from "./long-term/v2";
import { CE_V2, ceSeasonOpen } from "./consumer-entertainment/v2";
import { POPULAR_V2, popularExhausted } from "./popular/v2";
import { SPIKE_V2, oversoldRecovery } from "./short-term/v2";
import { runDay2DayReversalReplay } from "./day-2-day/v2";
import { RESEARCHERS } from "./registry";

describe("version 2 candidates", () => {
  it("RSI14 uses simple averages of the last 14 changes and stays blank across a missing bar", () => {
    const c = Float64Array.from([10, 11, 10, 11, 10, 11, 10, 11, 10, 11, 10, 11, 10, 11, 13, NaN, 12]);
    const r = rsi14(c);
    expect(r[13]).toBeNaN();
    expect(r[14]).toBeCloseTo(100 - 100 / (1 + 9 / 6));
    expect(r[16]).toBeNaN();
    expect(rsi14(Float64Array.from({ length: 16 }, (_, i) => 10 + i))[15]).toBe(100);
  });
  it("BYOB: two early losses no longer make an entry impossible", () => {
    const afterTwoLosses = { n: 2, wins: 0, winSessions: 0 };
    expect(byobScore({ H: 0, F: null, T: 100, V: 100, N: null, R: 100, I: null })).toBeLessThan(60);
    const h = smoothedHistory(afterTwoLosses);
    expect(h).toEqual({ n: 7, wins: 2, winSessions: 0 });
    expect(byobScore({ H: (h.wins / h.n) * 100, F: null, T: 100, V: 100, N: null, R: 100, I: null })).toBeGreaterThan(60);
    expect(smoothedHistory({ n: 0, wins: 0, winSessions: 0 }).wins / 5).toBe(0.4);
  });
  it("Long-Term: 3.5 x ATR first stop, same 3-month checkpoint, and the market gate stays shut without its inputs", () => {
    expect(LONG_TERM_V2.initialStopAtr).toBe(3.5);
    expect(LONG_TERM_V2.checkpoint).toBe(LONG_TERM_V1.checkpoint);
    const close = Float64Array.from([101, 99, 100, NaN]), avg = Float64Array.from([100, 100, 100, 100]);
    expect([0, 1, 2, 3].map((i) => marketAbove(close, avg, i))).toEqual([true, false, false, null]);
    expect(marketAbove(close, Float64Array.from([NaN]), 0)).toBeNull();
  });
  it("Consumer & Entertainment: May-July and October-November only, 12-session checkpoint, 2.5 x ATR", () => {
    const open = ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11", "12"].filter((m) => ceSeasonOpen(`2025-${m}-15`));
    expect(open).toEqual(["05", "06", "07", "10", "11"]);
    expect(CE_V2.checkpoint({ n: 0, wins: 0, winSessions: 0 }, { n: 0, wins: 0, winSessions: 0 })).toEqual({ sessions: 12 });
    expect(CE_V2.initialStopAtr).toBe(2.5);
  });
  it("Popular: skips surges above 7x and stocks already up more than 8% in 5 sessions, and has no fading-attention exit", () => {
    expect(popularExhausted(7, 0.08)).toBeNull();
    expect(popularExhausted(7.01, 0.02)).toBe("attention_climax");
    expect(popularExhausted(3, 0.081)).toBe("price_already_extended");
    expect(POPULAR_V2.exitSignal).toBeUndefined();
    expect(POPULAR_V2.initialStopAtr).toBe(2.5);
  });
  it("Short-Term: oversold recovery needs all three conditions and keeps the 3-day checkpoint", () => {
    expect(oversoldRecovery(29.9, -0.151, 1.51)).toBe(true);
    expect(oversoldRecovery(30, -0.2, 2)).toBe(false);
    expect(oversoldRecovery(20, -0.15, 2)).toBe(false);
    expect(oversoldRecovery(20, -0.2, 1.5)).toBe(false);
    expect(SPIKE_V2.checkpoint({ n: 0, wins: 0, winSessions: 0 }, { n: 0, wins: 0, winSessions: 0 })).toEqual({ calendarDays: 3 });
  });
  it("every candidate has its own key and names the baseline it is compared with", () => {
    const keys = Object.values(RESEARCHERS).map((r) => r.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const [id, def] of Object.entries(RESEARCHERS)) if (id.endsWith("-v2")) { expect(def.key.endsWith(":v2")).toBe(true); expect(RESEARCHERS[def.candidateOf!]!.key.endsWith(":v1")).toBe(true); }
  });
  it("splits closed trades by entry date", () => {
    const t = (entryDate: string, netReturn: number, status: ResearchTrade["status"] = "closed") => ({ entryDate, netReturn, status }) as ResearchTrade;
    const s = segmentStats([t("2024-06-28", 0.10), t("2024-06-28", -0.05), t("2024-07-01", 0.02), t("2024-07-02", 0.5, "open")], "2024-07-01");
    expect(s.entries_before_boundary).toMatchObject({ closed_trades: 2, win_rate_pct: "50.000000", profit_factor: "2.000000", sum_of_trade_returns_pct: "5.000000" });
    expect(s.entries_from_boundary).toMatchObject({ closed_trades: 1, profit_factor: null });
  });
});

describe("Day-2-Day version 2", () => {
  function run(last: Partial<BarRow>) {
    const ds: string[] = [];
    const d = new Date("2024-01-01T00:00:00Z");
    while (ds.length < 45) { if (d.getUTCDay() % 6 !== 0) ds.push(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() + 1); }
    const bar = (ticker: string, bar_date: string, price: number): BarRow => ({ ticker, bar_date, open: price, high: price + 0.1, low: price - 0.1, close: price, volume: 300_000 });
    const rows: BarRow[] = ds.map((x) => bar("SPY", x, 100));
    // Flat at 20, then ten sessions falling 2% each: oversold by the prior close.
    for (let i = 0; i < 44; i++) rows.push(bar("ABC", ds[i]!, 20 * 0.98 ** Math.max(0, i - 33)));
    const pc = 20 * 0.98 ** 10;
    rows.push({ ticker: "ABC", bar_date: ds[44]!, open: pc * 0.98, high: pc, low: pc * 0.975, close: pc * 0.995, volume: 300_000, ...last });
    return { ds, pc, trades: runDay2DayReversalReplay(buildMarket(rows, "SPY", ds[44]!)).trades.filter((t) => t.entryDate === ds[44]) };
  }
  it("buys the oversold gap-down at the open and sells at that session's close", () => {
    const { ds, pc, trades } = run({});
    expect(trades).toHaveLength(1);
    const t = trades[0]!;
    expect(t.entryDate).toBe(ds[44]); expect(t.exitDate).toBe(ds[44]); expect(t.entryPrice).toBeCloseTo(pc * 0.98); expect(t.exitPrice).toBeCloseTo(pc * 0.995);
    expect(t.exitReason).toBe("session_close"); expect(t.netReturn).toBeGreaterThan(0);
  });
  it("does not buy without a gap down of at least 1%", () => {
    const { pc } = run({});
    expect(run({ open: pc * 0.995 }).trades).toHaveLength(0);
  });
  it("takes the 1.5 x ATR stop when the low reached it", () => {
    const { pc } = run({});
    const t = run({ low: pc * 0.9 }).trades[0]!;
    expect(t.exitReason).toBe("intraday_stop_assumed_hit"); expect(t.exitPrice).toBe(t.initialStop);
  });
});
