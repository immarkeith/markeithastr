import type { Market } from "../market";
import { buildCurve, type ResearchTrade } from "../curve";
import { atr14, clip, ret, rollMean, splitNear } from "../indicators";
import { suspectedSplit } from "../short-term/spike";
import type { Observe } from "../universal/audits";

export const DAY2DAY_WEIGHTS = { M: 0.25, V: 0.20, H: 0.20, N: 0.15, P: 0.10, O: 0.05, C: 0.05 } as const;
export interface Day2DayFactors { M: number; V: number; H: number | null; N: number | null; P: number; O: number; C: number }
/** Unavailable factors are omitted and the remaining weights renormalised; they are never scored neutral. */
export function day2dayScore(f: Day2DayFactors): number {
  let sum = 0, weight = 0;
  for (const key of Object.keys(DAY2DAY_WEIGHTS) as Array<keyof typeof DAY2DAY_WEIGHTS>) {
    const v = f[key];
    if (v === null) continue;
    sum += DAY2DAY_WEIGHTS[key] * v; weight += DAY2DAY_WEIGHTS[key];
  }
  return sum / weight;
}

export const DAY2DAY_V1 = {
  key: "day-2-day:walk-forward:v1", version: "day-2-day-v1-daily-bars", marketTicker: "SPY",
  warmupSessions: 30, slippagePerSide: 0.0005, splitLookbackSessions: 20,
  minPrice: 3, minAverageVolume: 100_000, minGap: 0.01, maxGap: 0.08, minPriorRelativeVolume: 1.2, stopAtr: 1,
  scoreThreshold: 60, minPriorOutcomes: 2,
} as const;

/** Buys at the open and always sells the same session: at the close, or at the stop if the day's low reached it. Nothing is held overnight. */
export function runDay2DayReplay(market: Market, cfg: typeof DAY2DAY_V1 = DAY2DAY_V1, observe?: Observe) {
  const { sessions, tickers, series } = market;
  const mi = tickers.indexOf(cfg.marketTicker);
  if (mi < 0) throw new Error("Market benchmark bars missing");
  const spy = series[mi]!, slip = cfg.slippagePerSide;
  const ind = series.map((s) => ({ atr: atr14(s), avgVol: rollMean(s.v, 20), ret3: ret(s.c, 3), near: splitNear(s, cfg.splitLookbackSessions) }));
  const attrition: Record<string, number> = {};
  const bump = (reason: string) => { attrition[reason] = (attrition[reason] ?? 0) + 1; };
  // The optional observer only listens: it records each decision for the daily audits and cannot change one.
  const note = (ti: number, date: string, qualified: boolean, bought: boolean, reason: string, score: number | null = null) => observe?.({ ticker: tickers[ti]!, date, qualified, bought, reason, ...(score === null ? {} : { score }) });
  const turnedAway = (ti: number, date: string, reason: string) => { bump(reason); note(ti, date, false, false, reason); };
  const own = tickers.map(() => ({ n: 0, wins: 0 }));
  const trades: ResearchTrade[] = [];
  for (let si = cfg.warmupSessions; si < sessions.length; si++) {
    const date = sessions[si]!, p = si - 1;
    const marketGap = spy.o[si]! / spy.c[p]! - 1;
    const closedToday: Array<{ ti: number; win: boolean }> = [];
    for (let ti = 0; ti < tickers.length; ti++) {
      const s = series[ti]!, x = ind[ti]!;
      const o = s.o[si]!, pc = s.c[p]!;
      if (Number.isNaN(o) || Number.isNaN(pc)) continue;
      // Everything below is known at today's open: yesterday's close and indicators, plus the opening price itself.
      const atr = x.atr[p]!, avgVol = x.avgVol[p]!, r3 = x.ret3[p]!;
      if ([atr, avgVol, r3, marketGap].some(Number.isNaN)) { bump("indicator_history_missing"); continue; }
      const gap = o / pc - 1, rvol = s.v[p]! / avgVol;
      if (pc < cfg.minPrice || avgVol < cfg.minAverageVolume) { turnedAway(ti, date, "liquidity_filter"); continue; }
      if (gap < cfg.minGap || gap > cfg.maxGap) { turnedAway(ti, date, "no_opening_gap_in_range"); continue; }
      if (rvol < cfg.minPriorRelativeVolume || r3 <= 0) { turnedAway(ti, date, "no_prior_momentum_or_volume"); continue; }
      if (x.near[p] || suspectedSplit(pc, o)) { turnedAway(ti, date, "suspected_split"); continue; }
      const prior = own[ti]!;
      const score = day2dayScore({
        M: clip((r3 / 0.10) * 100), V: clip((rvol / 3) * 100),
        H: prior.n >= cfg.minPriorOutcomes ? (prior.wins / prior.n) * 100 : null, N: null,
        P: clip(((atr / pc - gap) / 0.05) * 100), O: clip((gap / 0.04) * 100), C: marketGap >= 0 ? 100 : 0,
      });
      if (score < cfg.scoreThreshold) { turnedAway(ti, date, "score_below_threshold"); continue; }
      const c = s.c[si]!, l = s.l[si]!;
      if (Number.isNaN(c) || Number.isNaN(l)) { bump("missing_bar"); note(ti, date, true, false, "missing_bar", score); continue; }
      bump(prior.n >= cfg.minPriorOutcomes ? "qualified_with_own_history" : "qualified_without_own_history");
      note(ti, date, true, true, "bought", score);
      const stop = o - cfg.stopAtr * atr, stopped = l <= stop, exit = stopped ? stop : c;
      const netReturn = (exit * (1 - slip)) / (o * (1 + slip)) - 1;
      trades.push({
        ticker: tickers[ti]!, signalDate: date, entryDate: date, entryPrice: o, initialStop: stop, checkpointDate: date,
        exitDate: date, exitPrice: exit, exitReason: stopped ? "intraday_stop_assumed_hit" : "session_close", status: "closed",
        extended: false, activationDate: null, sessions: 1, grossReturn: exit / o - 1, netReturn, score, marks: [[date, exit, exit * (1 - slip)]],
      });
      closedToday.push({ ti, win: netReturn > 0 });
    }
    // Today's outcomes become usable history only after today's close.
    for (const { ti, win } of closedToday) { const h = own[ti]!; h.n++; if (win) h.wins++; }
  }
  const closeByDate = new Map(sessions.map((d, i) => [d, spy.c[i]!]));
  const curve = buildCurve(trades, sessions, (d) => { const v = closeByDate.get(d); return v === undefined || Number.isNaN(v) ? null : v; }, slip);
  return { trades, attrition, ...curve };
}

export const DAY2DAY_FORMULA = {
  researcher: "Day-2-Day Researcher", methodology_version: DAY2DAY_V1.version, lifecycle: "starter_baseline_reduced_data_experiment",
  formula: "Official: S = 0.25M + 0.20V + 0.20H + 0.15N + 0.10P + 0.05O + 0.05C. Tested here: S = (0.25M + 0.20V + 0.20H + 0.10P + 0.05O + 0.05C) / 0.85, or / 0.65 until the stock has 2 finished trades",
  weights: { ...DAY2DAY_WEIGHTS },
  omitted_factors: { N: "news and catalysts: no stored input" },
  factors: {
    M: "clip(prior 3-session return / 0.10 * 100)",
    V: "clip((prior session volume / its 20-session average) / 3 * 100); same-session volume is not known at the open",
    H: "percentage of this researcher's own earlier trades in the same stock that were net winners, counted through the prior close",
    P: "clip(((prior ATR14 / prior close) - opening gap) / 0.05 * 100): typical daily range not yet used up by the gap",
    O: "clip(opening gap / 0.04 * 100)",
    C: "100 if SPY opens at or above its prior close, else 0",
  },
  universe: "whole stored market",
  filters: { min_prior_close: DAY2DAY_V1.minPrice, min_average_volume: DAY2DAY_V1.minAverageVolume, opening_gap_range: [DAY2DAY_V1.minGap, DAY2DAY_V1.maxGap],
    min_prior_relative_volume: DAY2DAY_V1.minPriorRelativeVolume, prior_3_session_return_positive: true, no_suspected_split_within_sessions: DAY2DAY_V1.splitLookbackSessions },
  score_threshold: DAY2DAY_V1.scoreThreshold, min_prior_outcomes_for_H: DAY2DAY_V1.minPriorOutcomes,
  entry: "that session's open; every qualifier is an independent hypothetical trade; no cash or slot limits",
  exit: "same session, always: the close, or open - 1 x prior ATR14 whenever the session low reached that stop (assumed hit even if price later recovered). No overnight positions",
  friction: "0.0005 slippage per side; $0 commissions", atr: "simple 14-session average of true range", warmup_sessions: DAY2DAY_V1.warmupSessions,
  data_limits: "daily raw unadjusted bars only: no minute data, so entries can only be at the open and intraday timing, spreads, halts and opening-auction fills are not modelled; real costs at the open are likely higher than the slippage used",
  broker_orders: false,
};
