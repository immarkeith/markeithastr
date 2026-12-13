import type { OwnHistory, SwingBase, SwingRules } from "../engine";
import { clip, perTicker, rangePosition, rollMean } from "../indicators";

/** Official V1 allocation. Entry and exit evidence are kept as two separate scores and never netted into one number. */
export const POPULAR_WEIGHTS = { popularityEntry: 0.20, popularityExit: 0.20, priceEntry: 0.20, priceExit: 0.20, history: 0.10, supporting: 0.10 } as const;
export interface PopularEntry { popularity: number; price: number; history: number | null; supporting: number }
export function popularEntryScore(f: PopularEntry): number {
  const w = POPULAR_WEIGHTS, base = w.popularityEntry * f.popularity + w.priceEntry * f.price + w.supporting * f.supporting;
  const weight = w.popularityEntry + w.priceEntry + w.supporting;
  return f.history === null ? base / weight : (base + w.history * f.history) / (weight + w.history);
}
export const popularExitScore = (popularity: number, price: number) =>
  (POPULAR_WEIGHTS.popularityExit * popularity + POPULAR_WEIGHTS.priceExit * price) / (POPULAR_WEIGHTS.popularityExit + POPULAR_WEIGHTS.priceExit);

export const POPULAR_CHECKPOINT = { startCalendarDays: 21, minClosedTrades: 20 } as const;
/** Three calendar weeks to start; afterwards the average hold of its own finished winners, using only trades already closed at the decision date. */
export function popularCheckpoint(_own: OwnHistory, all: OwnHistory) {
  if (all.n >= POPULAR_CHECKPOINT.minClosedTrades && all.wins > 0) return { sessions: Math.max(1, Math.round(all.winSessions / all.wins)) };
  return { calendarDays: POPULAR_CHECKPOINT.startCalendarDays };
}

interface Ind { sma10: Float64Array; sma20: Float64Array; dollar: Float64Array; avgDollar: Float64Array }
interface Ctx { base: SwingBase; ind: Array<Ind | null>; spySma50: Float64Array }

export const POPULAR_V1: SwingRules<Ctx> & { entryThreshold: number; exitThreshold: number; minPrice: number; minAverageDollarVolume: number; minSurge: number; minDayReturn: number; minPriorOutcomes: number } = {
  key: "popular:walk-forward:v1", version: "popular-v1-price-volume-proxy", marketTicker: "SPY",
  universe: null, warmupSessions: 50, slippagePerSide: 0.0005, splitLookbackSessions: 20,
  initialStopAtr: 2, extensionStopAtr: 1.5, breakevenLock: 1.001,
  entryThreshold: 65, exitThreshold: 70, minPrice: 3, minAverageDollarVolume: 1_000_000, minSurge: 2.5, minDayReturn: 0.03, minPriorOutcomes: 2,
  prepare(base) {
    const ind = perTicker(base.market, base.active, (s) => {
      const dollar = s.c.map((c, i) => c * s.v[i]!);
      return { sma10: rollMean(s.c, 10), sma20: rollMean(s.c, 20), dollar, avgDollar: rollMean(dollar, 20) };
    });
    return { base, ind, spySma50: rollMean(base.market.series[base.mi]!.c, 50) };
  },
  signal(ctx, ti, si, own) {
    const s = ctx.base.market.series[ti]!, x = ctx.ind[ti]!, c = s.c[si]!, pc = s.c[si - 1]!, atr = ctx.base.atr[ti]![si]!;
    // Normal attention is the 20 sessions before today, so today's surge is not measured against itself.
    const normal = x.avgDollar[si - 1]!, sma20 = x.sma20[si]!, spyAvg = ctx.spySma50[si]!;
    if ([normal, sma20, spyAvg, pc].some(Number.isNaN)) return "indicator_history_missing";
    if (c < this.minPrice || normal < this.minAverageDollarVolume) return "liquidity_filter";
    const surge = x.dollar[si]! / normal, dayReturn = c / pc - 1, pos = rangePosition(s, si);
    if (surge < this.minSurge) return "no_attention_surge";
    if (c <= sma20 || dayReturn <= this.minDayReturn || pos < 0.7) return "price_not_confirming";
    const score = popularEntryScore({
      popularity: clip((surge / 5) * 100),
      price: 0.5 * clip((dayReturn / 0.10) * 100) + 0.5 * pos * 100,
      history: own.n >= this.minPriorOutcomes ? (own.wins / own.n) * 100 : null,
      supporting: 0.5 * (ctx.base.market.series[ctx.base.mi]!.c[si]! > spyAvg ? 100 : 0) + 0.5 * clip(100 - (atr / c / 0.10) * 100),
    });
    return score >= this.entryThreshold ? score : "entry_score_below_threshold";
  },
  checkpoint: popularCheckpoint,
  healthy(ctx, ti, k, entryPrice) {
    const c = ctx.base.market.series[ti]!.c[k]!, avg = ctx.ind[ti]!.sma10[k]!;
    return Number.isNaN(avg) ? null : c > entryPrice && c >= avg;
  },
  exitSignal(ctx, ti, k) {
    const x = ctx.ind[ti]!, c = ctx.base.market.series[ti]!.c[k]!, atr = ctx.base.atr[ti]![k]!;
    const normal = x.avgDollar[k - 1]!, avg = x.sma10[k]!;
    if ([normal, avg, atr].some(Number.isNaN)) return null;
    const fadingAttention = clip(((1 - x.dollar[k]! / normal) / 0.5) * 100), fadingPrice = clip(((avg - c) / atr) * 100);
    return popularExitScore(fadingAttention, fadingPrice) >= this.exitThreshold ? "attention_and_price_faded" : null;
  },
};

export const POPULAR_FORMULA = {
  researcher: "Popular Researcher", methodology_version: POPULAR_V1.version, lifecycle: "starter_baseline_reduced_data_experiment",
  formula: "Official allocation: 20% popularity entry, 20% popularity exit, 20% price entry, 20% price exit, 10% historical similarities, 10% supporting factors. Entry score = (0.20 popularity + 0.20 price + 0.10 history + 0.10 supporting) / 0.60, or / 0.50 without history. Exit score = (0.20 fading attention + 0.20 fading price) / 0.40. The two scores are never netted",
  weights: { ...POPULAR_WEIGHTS },
  attention_proxy: "dollar volume (close x volume) against its own prior 20-session average; no news, search, social or ranking data is stored, so this is the only attention input",
  factors: {
    popularity_entry: "clip((dollar volume / prior 20-session average dollar volume) / 5 * 100)",
    price_entry: "0.5 * clip(day return / 0.10 * 100) + 0.5 * position of close in the day's range",
    history: "percentage of this researcher's own earlier closed trades in the same stock that were net winners, known at the signal close; omitted with fewer than 2",
    supporting: "0.5 * (100 if SPY closes above its 50-session average, else 0) + 0.5 * clip(100 - (ATR14/close)/0.10*100); news and catalysts are not available",
    popularity_exit: "clip((1 - dollar volume / prior 20-session average) / 0.5 * 100)",
    price_exit: "clip((10-session average close - close) / ATR14 * 100)",
  },
  universe: "whole stored market",
  filters: { min_price: POPULAR_V1.minPrice, min_average_dollar_volume: POPULAR_V1.minAverageDollarVolume, min_dollar_volume_surge: POPULAR_V1.minSurge, min_day_return: POPULAR_V1.minDayReturn,
    close_above_20_session_average: true, close_in_top_30pct_of_day_range: true, no_suspected_split_within_sessions: POPULAR_V1.splitLookbackSessions },
  entry_threshold: POPULAR_V1.entryThreshold, exit_threshold: POPULAR_V1.exitThreshold, min_prior_outcomes_for_history: POPULAR_V1.minPriorOutcomes,
  entry: "next session open after the signal close; every qualifier is an independent hypothetical trade; no cash or slot limits; one open trade per stock",
  initial_stop: "entry - 2 x ATR14 at the signal close; gap opens fill at the open",
  checkpoint: `first session on or after entry date + ${POPULAR_CHECKPOINT.startCalendarDays} calendar days until ${POPULAR_CHECKPOINT.minClosedTrades} of its own trades have closed; from then on the average sessions held by its own net-winning closed trades, counted only from trades closed by the signal date. Not a forced exit`,
  extension: "in profit and close at or above its 10-session average: hold on, stop raised at once to max(prior stop, entry x 1.001, highest high - 1.5 x ATR14) and only ever raised afterwards; otherwise sold at the next open",
  separate_exit: "any held session where the exit score reaches the threshold sells at the next open; fading attention alone cannot reach it while price holds above its 10-session average by less than 0.4 ATR",
  friction: "0.0005 slippage per side; $0 commissions", atr: "simple 14-session average of true range", warmup_sessions: POPULAR_V1.warmupSessions,
  data_limits: "daily raw unadjusted bars only; attention is a dollar-volume proxy, not real popularity data; lead-lag between attention and price inside a session cannot be seen",
  broker_orders: false,
};
