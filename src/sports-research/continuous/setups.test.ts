import { describe, expect, it } from "vitest";
import type { DailyBar } from "../../market-data/types";
import type { IndicatorSeries } from "./indicators";
import { SETUP_PARAMS_V1, momentumHealthy, pullbackInTrend, relativeStrength, volatilityBreakout } from "./setups";

function bars(count: number): DailyBar[] {
  return Array.from({ length: count }, (_, i) => ({ ticker: "TEST", bar_date: `2026-01-${String(i + 1).padStart(2, "0")}`, open: 100, high: 105, low: 95, close: 100, volume: 100 }));
}
function series(input: Partial<IndicatorSeries> & { bars: DailyBar[] }): IndicatorSeries {
  const n = input.bars.length, empty = () => Array<number | null>(n).fill(null);
  return { atr14: empty(), atr20: empty(), rsi14: empty(), ema9: empty(), ema20: empty(), sma50: empty(), rvol20: empty(), ret50: empty(), ...input };
}

describe("independent technical setups", () => {
  it("requires range compression, a real breakout, volume expansion and positive relative strength", () => {
    const b = bars(22), atr20 = Array<number | null>(22).fill(5), rvol20 = Array<number | null>(22).fill(1.6), ret50 = Array<number | null>(22).fill(0.1);
    b[21] = { ...b[21]!, close: 106 };
    const s = series({ bars: b, atr20, rvol20, ret50 });
    expect(volatilityBreakout(s, 21, 0.05, SETUP_PARAMS_V1)).toMatchObject({ triggered: true, reason: "breakout" });
    expect(volatilityBreakout(s, 21, 0.05, { ...SETUP_PARAMS_V1, breakoutMinRvol: 2 }).reason).toBe("no_volume_expansion");
    expect(volatilityBreakout(s, 21, -0.01, SETUP_PARAMS_V1).reason).toBe("weak_relative_strength");
  });

  it("rejects a range breakout when the accumulated range exceeds the compression limit", () => {
    const b = bars(22), atr20 = Array<number | null>(22).fill(1), rvol20 = Array<number | null>(22).fill(2), ret50 = Array<number | null>(22).fill(0.1);
    b[21] = { ...b[21]!, close: 106 };
    expect(volatilityBreakout(series({ bars: b, atr20, rvol20, ret50 }), 21, 0.05, SETUP_PARAMS_V1).reason).toBe("not_compressed");
  });

  it("requires an uptrend, exhaustion, a held floor and a confirmed calm reversal", () => {
    const b = bars(3);
    b[0] = { ...b[0]!, low: 96, close: 98 };
    b[1] = { ...b[1]!, low: 97, close: 100 };
    b[2] = { ...b[2]!, open: 99, high: 102, low: 98, close: 101 };
    const s = series({ bars: b, sma50: [90, 90, 90], ema20: [99, 99, 99], rsi14: [50, 45, 40], rvol20: [1, 1, 1] });
    expect(pullbackInTrend(s, 2, 0.05, SETUP_PARAMS_V1)).toMatchObject({ triggered: true, reason: "reversal_close_above_prior" });
    expect(pullbackInTrend(s, 2, -0.05, SETUP_PARAMS_V1).reason).toBe("no_structural_uptrend");
    const falling = b.map((item) => ({ ...item })); falling[2]!.low = 95;
    expect(pullbackInTrend(series({ ...s, bars: falling }), 2, 0.05, SETUP_PARAMS_V1).reason).toBe("continuing_decline");
  });

  it("measures relative strength against the market and checks momentum independently", () => {
    const b = bars(1); b[0] = { ...b[0]!, close: 102 };
    const s = series({ bars: b, ret50: [0.12], ema9: [100], rsi14: [55] });
    expect(relativeStrength(s, 0, 0.07)).toBeCloseTo(0.05);
    expect(momentumHealthy(s, 0)).toBe(true);
  });
});
