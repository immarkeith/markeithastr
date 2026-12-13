import type { OwnHistory, SwingBase, SwingRules } from "../engine";
import { clip, perTicker, rangePosition, ret, rollMax, rollMean, rollMin } from "../indicators";

/** The user-supplied list. BYOB never adds a ticker itself. */
export const BYOB_UNIVERSE = ["NVDA", "AMD", "MU", "DELL", "LRCX", "SHOP", "AVGO", "ASML", "ANET", "KLAC", "STX", "LITE", "FTNT", "MRVL", "AMAT"] as const;

export const BYOB_WEIGHTS = { H: 0.25, F: 0.20, T: 0.15, V: 0.10, N: 0.10, R: 0.10, I: 0.10 } as const;
export interface ByobFactors { H: number | null; F: number | null; T: number; V: number; N: number | null; R: number; I: number | null }
/** Unavailable factors are omitted and the remaining weights renormalised; they are never scored neutral. */
export function byobScore(f: ByobFactors): number {
  let sum = 0, weight = 0;
  for (const key of Object.keys(BYOB_WEIGHTS) as Array<keyof typeof BYOB_WEIGHTS>) {
    const v = f[key];
    if (v === null) continue;
    sum += BYOB_WEIGHTS[key] * v; weight += BYOB_WEIGHTS[key];
  }
  return sum / weight;
}

export const BYOB_CHECKPOINT = { seedCalendarDays: 14, minStockWins: 3, minResearcherWins: 5 } as const;
/** The suggested hold comes from the researcher's own finished winners: this stock's when it has enough, otherwise all of its stocks', otherwise the starting value. */
export function byobCheckpoint(own: OwnHistory, all: OwnHistory) {
  if (own.wins >= BYOB_CHECKPOINT.minStockWins) return { sessions: Math.max(1, Math.round(own.winSessions / own.wins)) };
  if (all.wins >= BYOB_CHECKPOINT.minResearcherWins) return { sessions: Math.max(1, Math.round(all.winSessions / all.wins)) };
  return { calendarDays: BYOB_CHECKPOINT.seedCalendarDays };
}

interface Ind { sma20: Float64Array; sma50: Float64Array; avgVol: Float64Array; hi20: Float64Array; lo20: Float64Array; ret20: Float64Array }
interface Ctx { base: SwingBase; ind: Array<Ind | null> }

export const BYOB_V1: SwingRules<Ctx> & { scoreThreshold: number; minPriorOutcomes: number } = {
  key: "byob:walk-forward:v1", version: "byob-v1-price-only", marketTicker: "SPY",
  universe: BYOB_UNIVERSE, warmupSessions: 50, slippagePerSide: 0.0005, splitLookbackSessions: 20,
  initialStopAtr: 2, extensionStopAtr: 1.5, breakevenLock: 1.001,
  scoreThreshold: 60, minPriorOutcomes: 2,
  prepare(base) {
    const ind = perTicker(base.market, base.active, (s) => ({ sma20: rollMean(s.c, 20), sma50: rollMean(s.c, 50), avgVol: rollMean(s.v, 20), hi20: rollMax(s.h, 20), lo20: rollMin(s.l, 20), ret20: ret(s.c, 20) }));
    return { base, ind };
  },
  signal(ctx, ti, si, own) {
    const s = ctx.base.market.series[ti]!, x = ctx.ind[ti]!, c = s.c[si]!, atr = ctx.base.atr[ti]![si]!;
    const sma20 = x.sma20[si]!, sma50 = x.sma50[si]!, avgVol = x.avgVol[si]!, hi = x.hi20[si]!, lo = x.lo20[si]!, r20 = x.ret20[si]!;
    if ([sma20, sma50, avgVol, hi, lo, r20].some(Number.isNaN)) return "indicator_history_missing";
    if (!(c > sma20 && sma20 > sma50)) return "not_in_uptrend";
    const breakout = c >= hi * 0.98, bounce = s.l[si]! <= sma20 * 1.02 && c > s.o[si]!;
    if (!breakout && !bounce) return "no_breakout_or_pullback_bounce";
    const T = 0.5 * clip((r20 / 0.15) * 100) + 0.5 * clip(((c - lo) / Math.max(hi - lo, 1e-4)) * 100);
    const V = 0.5 * clip((s.v[si]! / avgVol / 2) * 100) + 0.5 * rangePosition(s, si) * 100;
    const R = clip(100 - (atr / c / 0.08) * 50 - Math.max(0, (c - sma20) / atr - 2) * 25);
    const H = own.n >= this.minPriorOutcomes ? (own.wins / own.n) * 100 : null;
    const score = byobScore({ H, F: null, T, V, N: null, R, I: null });
    return score >= this.scoreThreshold ? score : "score_below_threshold";
  },
  checkpoint: byobCheckpoint,
  healthy(ctx, ti, k, entryPrice) {
    const c = ctx.base.market.series[ti]!.c[k]!, avg = ctx.ind[ti]!.sma20[k]!;
    return Number.isNaN(avg) ? null : c > entryPrice && c >= avg;
  },
};

export const BYOB_FORMULA = {
  researcher: "BYOB Researcher", methodology_version: BYOB_V1.version, lifecycle: "starter_baseline_reduced_data_experiment",
  formula: "Official: S = 0.25H + 0.20F + 0.15T + 0.10V + 0.10N + 0.10R + 0.10I. Tested here: S = (0.25H + 0.15T + 0.10V + 0.10R) / 0.60, or (0.15T + 0.10V + 0.10R) / 0.35 until the stock has 2 finished trades",
  weights: { ...BYOB_WEIGHTS },
  omitted_factors: { F: "fundamentals: no stored input", N: "news and catalysts: no stored input", I: "specialist intelligence: not consulted in V1" },
  factors: {
    H: "percentage of this researcher's own earlier closed trades in the same stock that were net winners, known at the signal close",
    T: "0.5 * clip(20-session return / 0.15 * 100) + 0.5 * position of close in the 20-session high-low range",
    V: "0.5 * clip((volume / 20-session average volume) / 2 * 100) + 0.5 * position of close in the day's range (buying pressure proxy)",
    R: "clip(100 - (ATR14/close)/0.08*50 - max(0, (close - 20-session average)/ATR14 - 2) * 25)",
  },
  universe: [...BYOB_UNIVERSE],
  filters: { close_above_20_above_50_session_average: true, setup: "close within 2% of the 20-session high, or low within 2% of the 20-session average with close above open", no_suspected_split_within_sessions: BYOB_V1.splitLookbackSessions },
  score_threshold: BYOB_V1.scoreThreshold, min_prior_outcomes_for_H: BYOB_V1.minPriorOutcomes,
  entry: "next session open after the signal close; one open trade per stock; no cash or slot limits",
  initial_stop: "entry - 2 x ATR14 at the signal close; gap opens fill at the open",
  checkpoint: `learned from own finished results at each signal date: average sessions held by this stock's net-winning closed trades once it has ${BYOB_CHECKPOINT.minStockWins}; otherwise by all BYOB winners once there are ${BYOB_CHECKPOINT.minResearcherWins}; before that a starting ${BYOB_CHECKPOINT.seedCalendarDays} calendar days. Not a forced exit`,
  extension: "in profit and close at or above its 20-session average: hold on, stop raised at once to max(prior stop, entry x 1.001, highest high - 1.5 x ATR14) and only ever raised afterwards; otherwise sold at the next open",
  friction: "0.0005 slippage per side; $0 commissions", atr: "simple 14-session average of true range", warmup_sessions: BYOB_V1.warmupSessions,
  data_limits: "daily raw unadjusted bars only; three of seven official factors (40% of the weight) are untested; the list was supplied in 2026, so results say how the formula trades these stocks, not that the stocks could have been picked in advance",
  broker_orders: false,
};
