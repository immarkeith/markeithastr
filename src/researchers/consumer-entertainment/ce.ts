import type { SwingBase, SwingRules } from "../engine";
import { clip, perTicker, ret, rollMean } from "../indicators";

/** Recognisable consumer and entertainment businesses with stored history. A starting list, not a permanent cap; brand recognition is not a signal. */
export const CE_UNIVERSE = [
  "AAPL", "AMZN", "ABNB", "BBY", "CCL", "CELH", "CMCSA", "CMG", "CZR", "DECK", "DIS", "DKNG", "EA", "EBAY", "FOX", "FOXA", "FUN", "GIS", "HAS", "KO",
  "LEVI", "LULU", "LVS", "LYV", "MAT", "MGM", "MNST", "NFLX", "NKE", "NWSA", "ONON", "PARA", "PENN", "PEP", "QSR", "RCL", "RL", "ROST", "SBUX", "SKX",
  "SONY", "SPOT", "STZ", "TAP", "TGT", "TJX", "TPR", "TTWO", "UA", "UAA", "ULTA", "VFC", "WBD", "WH", "WMG", "WMT", "WYNN",
] as const;

/** Official V1 weights. D, C and E need demand, catalyst and earnings data the stored prices do not contain. */
export const CE_WEIGHTS = { D: 0.20, C: 0.20, T: 0.20, V: 0.15, E: 0.15, R: 0.10 } as const;
export interface CeFactors { D: number | null; C: number | null; T: number; V: number; E: number | null; R: number }
/** Unavailable factors are omitted and the remaining weights renormalised; they are never scored neutral. */
export function ceScore(f: CeFactors): number {
  let sum = 0, weight = 0;
  for (const key of Object.keys(CE_WEIGHTS) as Array<keyof typeof CE_WEIGHTS>) {
    const v = f[key];
    if (v === null) continue;
    sum += CE_WEIGHTS[key] * v; weight += CE_WEIGHTS[key];
  }
  return sum / weight;
}

interface Ind { sma5: Float64Array; sma20: Float64Array; sma50: Float64Array; avgVol: Float64Array; ret10: Float64Array }
interface Ctx { base: SwingBase; ind: Array<Ind | null>; spyRet10: Float64Array }

export const CE_V1: SwingRules<Ctx> & { scoreThreshold: number; minPrice: number; minAverageVolume: number } = {
  key: "consumer-entertainment:walk-forward:v1", version: "consumer-entertainment-v1-price-only", marketTicker: "SPY",
  universe: CE_UNIVERSE, warmupSessions: 50, slippagePerSide: 0.0005, splitLookbackSessions: 20,
  initialStopAtr: 2, extensionStopAtr: 1.5, breakevenLock: 1.001,
  scoreThreshold: 70, minPrice: 5, minAverageVolume: 50_000,
  prepare(base) {
    const ind = perTicker(base.market, base.active, (s) => ({ sma5: rollMean(s.c, 5), sma20: rollMean(s.c, 20), sma50: rollMean(s.c, 50), avgVol: rollMean(s.v, 20), ret10: ret(s.c, 10) }));
    return { base, ind, spyRet10: ret(base.market.series[base.mi]!.c, 10) };
  },
  signal(ctx, ti, si) {
    const s = ctx.base.market.series[ti]!, x = ctx.ind[ti]!, c = s.c[si]!, atr = ctx.base.atr[ti]![si]!;
    const sma20 = x.sma20[si]!, sma50 = x.sma50[si]!, avgVol = x.avgVol[si]!, r10 = x.ret10[si]!, m10 = ctx.spyRet10[si]!;
    if ([sma20, sma50, avgVol, r10, m10].some(Number.isNaN)) return "indicator_history_missing";
    if (c < this.minPrice || avgVol < this.minAverageVolume) return "liquidity_filter";
    if (c <= sma20) return "not_in_uptrend";
    const T = 0.5 * (sma20 > sma50 ? 100 : 50) + 0.5 * clip(((r10 - m10 + 0.05) / 0.15) * 100);
    const V = clip((s.v[si]! / avgVol / 2.5) * 100);
    // Risk can pull the score down: high volatility and a close stretched far above its 20-session average both cost points.
    const R = clip(100 - (atr / c / 0.06) * 50 - Math.max(0, (c - sma20) / atr - 2) * 25);
    const score = ceScore({ D: null, C: null, T, V, E: null, R });
    return score >= this.scoreThreshold ? score : "score_below_threshold";
  },
  checkpoint: () => ({ calendarDays: 7 }),
  healthy(ctx, ti, k, entryPrice) {
    const c = ctx.base.market.series[ti]!.c[k]!, avg = ctx.ind[ti]!.sma5[k]!;
    return Number.isNaN(avg) ? null : c > entryPrice && c >= avg;
  },
};

export const CE_FORMULA = {
  researcher: "Consumer & Entertainment Researcher", methodology_version: CE_V1.version, lifecycle: "starter_baseline_reduced_data_experiment",
  formula: "Official: S = 0.20D + 0.20C + 0.20T + 0.15V + 0.15E + 0.10R. Tested here: S = (0.20T + 0.15V + 0.10R) / 0.45",
  weights: { ...CE_WEIGHTS },
  omitted_factors: { D: "consumer demand and brand strength: no stored input", C: "business and industry catalysts: no stored input", E: "earnings and financial developments: no stored input" },
  factors: {
    T: "0.5 * (100 if 20-session average close is above the 50-session average, else 50) + 0.5 * clip(((10-session return - SPY 10-session return) + 0.05) / 0.15 * 100)",
    V: "clip((volume / 20-session average volume) / 2.5 * 100)",
    R: "clip(100 - (ATR14/close)/0.06*50 - max(0, (close - 20-session average)/ATR14 - 2) * 25); risk reduces the score",
  },
  universe: [...CE_UNIVERSE],
  filters: { min_price: CE_V1.minPrice, min_average_volume: CE_V1.minAverageVolume, close_above_20_session_average: true, no_suspected_split_within_sessions: CE_V1.splitLookbackSessions },
  score_threshold: CE_V1.scoreThreshold,
  entry: "next session open after the signal close; every qualifier is an independent hypothetical trade; no cash or slot limits; one open trade per stock",
  initial_stop: "entry - 2 x ATR14 at the signal close; gap opens fill at the open",
  checkpoint: "first session on or after entry date + 7 calendar days; not a forced exit",
  extension: "in profit and close at or above its 5-session average: hold on, stop raised at once to max(prior stop, entry x 1.001, highest high - 1.5 x ATR14) and only ever raised afterwards; otherwise sold at the next open",
  friction: "0.0005 slippage per side; $0 commissions", atr: "simple 14-session average of true range", warmup_sessions: CE_V1.warmupSessions,
  data_limits: "daily raw unadjusted bars only; three of six official factors (55% of the weight) are untested; the universe is a fixed present-day list, not point-in-time membership",
  broker_orders: false,
};
