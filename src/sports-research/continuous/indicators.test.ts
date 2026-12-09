import { describe, expect, it } from "vitest";
import type { DailyBar } from "../../market-data/types";
import { computeIndicators, relativeVolume, wilderAtr } from "./indicators";

const bar = (close: number, high = close, low = close, volume = 100): DailyBar => ({ ticker: "TEST", bar_date: "2026-01-01", open: close, high, low, close, volume });

describe("causal market indicators", () => {
  it("matches a hand-calculated Wilder ATR seed", () => {
    const bars = [bar(100), bar(101, 102, 100), bar(102, 103, 100)];
    expect(wilderAtr(bars, 2)).toEqual([null, null, 2.5]);
  });

  it("uses only prior sessions for relative volume", () => {
    const bars = [bar(100, 100, 100, 10), bar(100, 100, 100, 20), bar(100, 100, 100, 30)];
    expect(relativeVolume(bars, 2)).toEqual([null, null, 2]);
  });

  it("does not let a future close change an earlier indicator", () => {
    const bars = Array.from({ length: 60 }, (_, i) => bar(100 + i, 101 + i, 99 + i, 1000 + i));
    const changed = bars.map((item, i) => i === 59 ? { ...item, close: 10_000 } : item);
    expect(computeIndicators(changed).ema20[50]).toBe(computeIndicators(bars).ema20[50]);
    expect(computeIndicators(changed).ret50[50]).toBe(computeIndicators(bars).ret50[50]);
  });
});
