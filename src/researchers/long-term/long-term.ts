import type { SwingBase, SwingRules } from "../engine";
import { clip, perTicker, ret, rollDrawdown, rollMax, rollMean } from "../indicators";

/** Share of the trailing window's sessions that closed above the 50-session average. */
function aboveShare(c: Float64Array, sma50: Float64Array, len: number): Float64Array {
  const flag = c.map((v, i) => { const a = sma50[i]!; return Number.isNaN(v) || Number.isNaN(a) ? NaN : v > a ? 1 : 0; });
  return rollMean(flag, len);
}

/** Official weights are unconfirmed, so the two price-observable dimensions are averaged without weights; fundamental growth is not tested. */
export const longTermScore = (trendConsistency: number, resilience: number) => (trendConsistency + resilience) / 2;

interface Ind { sma50: Float64Array; sma200: Float64Array; avgVol: Float64Array; hi63: Float64Array; ret63: Float64Array; above: Float64Array; dd126: Float64Array }
interface Ctx { base: SwingBase; ind: Array<Ind | null>; spyRet63: Float64Array }

export const LONG_TERM_V1: SwingRules<Ctx> & { scoreThreshold: number; minPrice: number; minAverageVolume: number; minExcessReturn: number } = {
  key: "long-term:walk-forward:v1", version: "long-term-v1-price-only", marketTicker: "SPY",
  universe: null, warmupSessions: 200, slippagePerSide: 0.0005, splitLookbackSessions: 200,
  initialStopAtr: 2.5, extensionStopAtr: 2, breakevenLock: 1.001,
  scoreThreshold: 70, minPrice: 10, minAverageVolume: 100_000, minExcessReturn: 0.10,
  prepare(base) {
    const ind = perTicker(base.market, base.active, (s) => {
      const sma50 = rollMean(s.c, 50);
      return { sma50, sma200: rollMean(s.c, 200), avgVol: rollMean(s.v, 20), hi63: rollMax(s.c, 63), ret63: ret(s.c, 63), above: aboveShare(s.c, sma50, 63), dd126: rollDrawdown(s.c, 126) };
    });
    return { base, ind, spyRet63: ret(base.market.series[base.mi]!.c, 63) };
  },
  signal(ctx, ti, si) {
    const x = ctx.ind[ti]!, c = ctx.base.market.series[ti]!.c[si]!;
    const sma50 = x.sma50[si]!, sma200 = x.sma200[si]!, avgVol = x.avgVol[si]!, hi = x.hi63[si]!, r63 = x.ret63[si]!, above = x.above[si]!, dd = x.dd126[si]!, m63 = ctx.spyRet63[si]!;
    if ([sma50, sma200, avgVol, hi, r63, above, dd, m63].some(Number.isNaN)) return "indicator_history_missing";
    if (c < this.minPrice || avgVol < this.minAverageVolume) return "liquidity_filter";
    if (!(c > sma50 && sma50 > sma200)) return "not_in_long_uptrend";
    if (r63 - m63 < this.minExcessReturn || c < hi * 0.98) return "not_leading_the_market";
    const score = longTermScore(above * 100, clip(100 - (dd / 0.40) * 100));
    return score >= this.scoreThreshold ? score : "score_below_threshold";
  },
  checkpoint: () => ({ calendarMonths: 3 }),
  healthy(ctx, ti, k, entryPrice) {
    const c = ctx.base.market.series[ti]!.c[k]!, avg = ctx.ind[ti]!.sma50[k]!;
    return Number.isNaN(avg) ? null : c > entryPrice && c >= avg;
  },
};

export const LONG_TERM_FORMULA = {
  researcher: "Long-Term Researcher", methodology_version: LONG_TERM_V1.version, lifecycle: "starter_baseline_reduced_data_experiment",
  formula: "Official dimensions: fundamental growth, trend consistency, resilience (weights unconfirmed). Tested here: S = (trend consistency + resilience) / 2, unweighted",
  omitted_factors: { fundamental_growth: "revenue, earnings, margins and cash flow: no stored input" },
  factors: {
    trend_consistency: "percentage of the last 63 sessions that closed above the 50-session average",
    resilience: "clip(100 - (largest peak-to-trough fall of the close in the last 126 sessions) / 0.40 * 100)",
  },
  universe: "whole stored market",
  filters: { min_price: LONG_TERM_V1.minPrice, min_average_volume: LONG_TERM_V1.minAverageVolume, close_above_50_above_200_session_average: true,
    min_63_session_return_over_spy: LONG_TERM_V1.minExcessReturn, close_within_pct_of_63_session_closing_high: 2, no_suspected_split_within_sessions: LONG_TERM_V1.splitLookbackSessions },
  score_threshold: LONG_TERM_V1.scoreThreshold,
  entry: "next session open after the signal close; every qualifier is an independent hypothetical trade; no cash or slot limits; one open trade per stock",
  initial_stop: "entry - 2.5 x ATR14 at the signal close; gap opens fill at the open",
  checkpoint: "first session on or after entry date + 3 calendar months (calendar arithmetic); not a forced exit",
  extension: "in profit and close at or above its 50-session average: hold on, stop raised at once to max(prior stop, entry x 1.001, highest high - 2 x ATR14) and only ever raised afterwards; otherwise sold at the next open",
  friction: "0.0005 slippage per side; $0 commissions", atr: "simple 14-session average of true range", warmup_sessions: LONG_TERM_V1.warmupSessions,
  data_limits: "daily raw unadjusted bars only; fundamental growth is untested; official numerical weights were never confirmed, so this unweighted average is a labelled experiment, not the official formula",
  broker_orders: false,
};
