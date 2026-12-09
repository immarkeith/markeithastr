import { describe, expect, it } from "vitest";
import type { DailyBar } from "../../market-data/types";
import type { IndicatorSeries } from "./indicators";
import { HORIZON_GRID, fixedHorizonOutcome, netReturn, ratchetTrailStop } from "./horizons";
import { simulateTrade } from "./replay";

const bar = (date: string, open: number, high: number, low: number, close: number): DailyBar => ({ ticker: "TEST", bar_date: date, open, high, low, close, volume: 100 });
function series(bars: DailyBar[], healthy: boolean[], atr = 10): IndicatorSeries {
  return { bars, atr14: bars.map(() => atr), atr20: bars.map(() => atr), rsi14: bars.map((_, i) => healthy[i] ? 55 : 40), ema9: bars.map(() => 100), ema20: bars.map(() => 100), sma50: bars.map(() => 90), rvol20: bars.map(() => 1), ret50: bars.map(() => 0.1) };
}

describe("empirical horizons and adaptive exits", () => {
  it("tests tactical through structural horizons without assigning one to a role", () => {
    expect(HORIZON_GRID).toEqual([2, 3, 5, 10, 20, 40, 60, 120, 252]);
  });

  it("matches a hand-calculated 4% horizon return and a realistic gap-down fill", () => {
    const bars = [bar("2026-01-01", 100, 102, 96, 101), bar("2026-01-02", 100, 103, 99, 102), bar("2026-01-03", 104, 105, 103, 104)];
    const horizon = fixedHorizonOutcome(bars, 0, 2, 95, 0);
    expect(horizon).toMatchObject({ maturityIndex: 2, exit: "horizon_open" });
    expect(horizon?.net).toBeCloseTo(0.04);
    const gap = bars.map((item) => ({ ...item })); gap[1] = bar("2026-01-02", 90, 91, 89, 90);
    const stopped = fixedHorizonOutcome(gap, 0, 2, 95, 0);
    expect(stopped).toMatchObject({ maturityIndex: 1, exit: "gap_stop" });
    expect(stopped?.net).toBeCloseTo(-0.1);
    expect(netReturn(100, 104, 0)).toBeCloseTo(0.04);
  });

  it("starts the trailing high at activation and ratchets without decreasing", () => {
    expect(ratchetTrailStop(null, 120, 10, 2)).toBe(100);
    expect(ratchetTrailStop(100, 130, 10, 2)).toBe(110);
    expect(ratchetTrailStop(110, 115, 10, 2)).toBe(110);
    const bars = [bar("2026-01-01", 100, 200, 90, 105), bar("2026-01-02", 100, 120, 95, 115), bar("2026-01-03", 110, 130, 105, 125), bar("2026-01-04", 109, 110, 108, 109)];
    const result = simulateTrade(series(bars, [true, true, true, true]), 0, 2, 80, { slippagePerSide: 0, trailStopAtr: 2 });
    expect(result).toMatchObject({ exitIndex: 3, exitPrice: 109, reason: "trail_stop_gap_open", extended: true, activation: 1 });
  });

  it("treats the scheduled horizon as a checkpoint and exits next open when momentum is unhealthy", () => {
    const bars = [bar("2026-01-01", 100, 102, 90, 105), bar("2026-01-02", 100, 120, 95, 115), bar("2026-01-03", 107, 108, 106, 107)];
    const result = simulateTrade(series(bars, [true, false, false]), 0, 2, 80, { slippagePerSide: 0, trailStopAtr: 2 });
    expect(result).toMatchObject({ exitIndex: 2, exitPrice: 107, reason: "scheduled_checkpoint_momentum_not_healthy", extended: false });
  });
});
