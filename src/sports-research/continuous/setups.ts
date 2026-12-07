import type { IndicatorSeries } from "./indicators";

export type SetupName = "volatility_breakout" | "pullback_in_trend" | "catalyst_pre_event" | "catalyst_event_window" | "catalyst_post_event";
export const TECHNICAL_SETUPS: SetupName[] = ["volatility_breakout", "pullback_in_trend"];

export interface SetupParams {
  compressionMax: number;     // K_comp, calibrated within 3.0–4.5
  breakoutMinRvol: number;    // relative volume expansion
  pullbackMaxRsi: number;
  climaxRvol: number;         // volume at/above this is climax, not a calm reversal
}

export const SETUP_PARAMS_V1: SetupParams = { compressionMax: 4.5, breakoutMinRvol: 1.5, pullbackMaxRsi: 45, climaxRvol: 2.0 };

export interface SetupCheck { triggered: boolean; reason: string; features: Record<string, number | null> }

/** RS50 = ticker 50-session return minus market 50-session return, both known at close i. */
export function relativeStrength(series: IndicatorSeries, i: number, marketRet50: number | null): number | null {
  const own = series.ret50[i];
  return own === null || own === undefined || marketRet50 === null ? null : own - marketRet50;
}

/**
 * Volatility breakout at close i: the 20-session range BEFORE i is compared with ATR20 at i-1
 * (accumulated range vs. accumulated true range), then a close above that range on expanded volume and positive RS.
 */
export function volatilityBreakout(s: IndicatorSeries, i: number, rs: number | null, p: SetupParams): SetupCheck {
  const bar = s.bars[i];
  const atr = s.atr20[i - 1];
  const rvol = s.rvol20[i];
  if (!bar || i < 21 || atr === null || atr === undefined || atr <= 0 || rvol === null || rvol === undefined || rs === null) {
    return { triggered: false, reason: "insufficient_history", features: {} };
  }
  let high = -Infinity, low = Infinity;
  for (let k = i - 20; k < i; k++) { high = Math.max(high, s.bars[k]!.high); low = Math.min(low, s.bars[k]!.low); }
  const ratio = (high - low) / atr;
  const features = { compression_ratio: ratio, rvol20: rvol, rs50: rs, prior_range_high: high };
  if (ratio > p.compressionMax) return { triggered: false, reason: "not_compressed", features };
  if (bar.close <= high) return { triggered: false, reason: "no_range_breakout", features };
  if (rvol < p.breakoutMinRvol) return { triggered: false, reason: "no_volume_expansion", features };
  if (rs <= 0) return { triggered: false, reason: "weak_relative_strength", features };
  return { triggered: true, reason: "breakout", features };
}

/** Pullback: uptrend → exhaustion near EMA20 → floor hold → confirmed reversal (no single-day midpoint bounce alone). */
export function pullbackInTrend(s: IndicatorSeries, i: number, rs: number | null, p: SetupParams): SetupCheck {
  const bar = s.bars[i], prev = s.bars[i - 1], prev2 = s.bars[i - 2];
  const sma50 = s.sma50[i], rsi = s.rsi14[i], ema20 = s.ema20[i], rvol = s.rvol20[i];
  if (!bar || !prev || !prev2 || sma50 == null || rsi == null || ema20 == null || rvol == null || rs === null) {
    return { triggered: false, reason: "insufficient_history", features: {} };
  }
  const features = { rsi14: rsi, rs50: rs, ema20, sma50, rvol20: rvol };
  if (!(bar.close > sma50 && rs > 0)) return { triggered: false, reason: "no_structural_uptrend", features };
  if (!(rsi <= p.pullbackMaxRsi && bar.low <= ema20)) return { triggered: false, reason: "no_exhaustion_dip", features };
  if (bar.low < Math.min(prev.low, prev2.low)) return { triggered: false, reason: "continuing_decline", features };
  const calmUpClose = bar.close > prev.close && rvol < p.climaxRvol;
  const pivotClose = bar.close >= (bar.high + bar.low) / 2 && bar.close > bar.open;
  if (!calmUpClose && !pivotClose) return { triggered: false, reason: "stabilizing_unconfirmed", features };
  return { triggered: true, reason: calmUpClose ? "reversal_close_above_prior" : "reversal_higher_pivot", features };
}

/** Momentum health used at the scheduled checkpoint and during extension. */
export function momentumHealthy(s: IndicatorSeries, i: number): boolean | null {
  const bar = s.bars[i], e9 = s.ema9[i], rsi = s.rsi14[i];
  if (!bar || e9 == null || rsi == null) return null;
  return bar.close > e9 && rsi >= 50;
}
