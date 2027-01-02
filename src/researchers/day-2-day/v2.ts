import type { Market } from "../market";
import { buildCurve, type ResearchTrade } from "../curve";
import { atr14, ret, rollMean, rsi14, splitNear } from "../indicators";
import { EVIDENCE_STATUS } from "../segments";
import { suspectedSplit } from "../short-term/spike";
import type { Observe } from "../universal/audits";

export const DAY2DAY_V2 = {
  key: "day-2-day:walk-forward:v2", version: "day-2-day-v2-oversold-gap-reversal", marketTicker: "SPY",
  warmupSessions: 30, slippagePerSide: 0.0005, splitLookbackSessions: 20,
  minPrice: 5, minAverageVolume: 200_000, maxPriorReturn3: -0.04, maxPriorRsi: 32, minGap: -0.06, maxGap: -0.01, minAtrPct: 0.015, stopAtr: 1.5,
} as const;

/** Candidate: buy an oversold stock that gaps down at the open and sell the same session. Everything used is known at that open. */
export function runDay2DayReversalReplay(market: Market, cfg: typeof DAY2DAY_V2 = DAY2DAY_V2, observe?: Observe) {
  const { sessions, tickers, series } = market;
  const mi = tickers.indexOf(cfg.marketTicker);
  if (mi < 0) throw new Error("Market benchmark bars missing");
  const spy = series[mi]!, slip = cfg.slippagePerSide;
  const ind = series.map((s) => ({ atr: atr14(s), avgVol: rollMean(s.v, 20), ret3: ret(s.c, 3), rsi: rsi14(s.c), near: splitNear(s, cfg.splitLookbackSessions) }));
  const attrition: Record<string, number> = {};
  const bump = (reason: string) => { attrition[reason] = (attrition[reason] ?? 0) + 1; };
  // The optional observer only listens: it records each decision for the daily audits and cannot change one.
  const note = (ti: number, date: string, qualified: boolean, bought: boolean, reason: string, score: number | null = null) => observe?.({ ticker: tickers[ti]!, date, qualified, bought, reason, ...(score === null ? {} : { score }) });
  const turnedAway = (ti: number, date: string, reason: string) => { bump(reason); note(ti, date, false, false, reason); };
  const trades: ResearchTrade[] = [];
  for (let si = cfg.warmupSessions; si < sessions.length; si++) {
    const date = sessions[si]!, p = si - 1;
    for (let ti = 0; ti < tickers.length; ti++) {
      const s = series[ti]!, x = ind[ti]!;
      const o = s.o[si]!, pc = s.c[p]!;
      if (Number.isNaN(o) || Number.isNaN(pc)) continue;
      const atr = x.atr[p]!, avgVol = x.avgVol[p]!, r3 = x.ret3[p]!, rsi = x.rsi[p]!;
      if ([atr, avgVol, r3, rsi].some(Number.isNaN)) { bump("indicator_history_missing"); continue; }
      if (pc < cfg.minPrice || avgVol < cfg.minAverageVolume || atr / pc < cfg.minAtrPct) { turnedAway(ti, date, "liquidity_or_range_filter"); continue; }
      if (r3 > cfg.maxPriorReturn3 || rsi > cfg.maxPriorRsi) { turnedAway(ti, date, "not_oversold"); continue; }
      const gap = o / pc - 1;
      if (gap < cfg.minGap || gap > cfg.maxGap) { turnedAway(ti, date, "no_gap_down_in_range"); continue; }
      if (x.near[p] || suspectedSplit(pc, o)) { turnedAway(ti, date, "suspected_split"); continue; }
      const c = s.c[si]!, l = s.l[si]!;
      if (Number.isNaN(c) || Number.isNaN(l)) { bump("missing_bar"); note(ti, date, true, false, "missing_bar", 100 - rsi); continue; }
      bump("qualified"); note(ti, date, true, true, "bought", 100 - rsi);
      const stop = o - cfg.stopAtr * atr, stopped = l <= stop, exit = stopped ? stop : c;
      trades.push({
        ticker: tickers[ti]!, signalDate: date, entryDate: date, entryPrice: o, initialStop: stop, checkpointDate: date,
        exitDate: date, exitPrice: exit, exitReason: stopped ? "intraday_stop_assumed_hit" : "session_close", status: "closed",
        extended: false, activationDate: null, sessions: 1, grossReturn: exit / o - 1, netReturn: (exit * (1 - slip)) / (o * (1 + slip)) - 1,
        score: 100 - rsi, marks: [[date, exit, exit * (1 - slip)]],
      });
    }
  }
  const closeByDate = new Map(sessions.map((d, i) => [d, spy.c[i]!]));
  const curve = buildCurve(trades, sessions, (d) => { const v = closeByDate.get(d); return v === undefined || Number.isNaN(v) ? null : v; }, slip);
  return { trades, attrition, ...curve };
}

export const DAY2DAY_V2_FORMULA = {
  researcher: "Day-2-Day Researcher", methodology_version: DAY2DAY_V2.version, lifecycle: "v2_candidate_experimental", evidence_status: EVIDENCE_STATUS,
  formula: "Setup gate, not a weighted score: prior 3-session return <= -4%, prior RSI14 <= 32, opening gap between -6% and -1%, prior ATR14 at least 1.5% of the prior close. The recorded score is 100 - prior RSI14 and is not used to rank or filter",
  changes_from_v1: ["replaces V1's gap-up momentum score with an oversold gap-down reversal setup", "V1's weighted factors and own history are not used", "prior close at least $5 and prior 20-session average volume at least 200,000", "stop widened from 1 to 1.5 x prior ATR14"],
  factors: { rsi14: "100 - 100 / (1 + average gain / average loss) over the 14 close-to-close changes ending at the prior close, simple averages", prior_return3: "prior close / close 3 sessions before it - 1", gap: "open / prior close - 1" },
  universe: "whole stored market",
  filters: { min_prior_close: DAY2DAY_V2.minPrice, min_average_volume: DAY2DAY_V2.minAverageVolume, max_prior_3_session_return: DAY2DAY_V2.maxPriorReturn3, max_prior_rsi14: DAY2DAY_V2.maxPriorRsi,
    opening_gap_range: [DAY2DAY_V2.minGap, DAY2DAY_V2.maxGap], min_prior_atr_pct: DAY2DAY_V2.minAtrPct, no_suspected_split_within_sessions: DAY2DAY_V2.splitLookbackSessions },
  entry: "that session's open; every qualifier is an independent hypothetical trade; no cash or slot limits",
  exit: "same session, always: the close, or open - 1.5 x prior ATR14 whenever the session low reached that stop (assumed hit even if price later recovered). No overnight positions",
  friction: "0.0005 slippage per side; $0 commissions", atr: "simple 14-session average of true range", warmup_sessions: DAY2DAY_V2.warmupSessions,
  data_limits: "daily raw unadjusted bars only: no minute data, so entries can only be at the open and intraday timing, spreads, halts and opening-auction fills are not modelled; a stock gapping down after a sell-off is where real opening costs are likely well above the slippage used",
  broker_orders: false,
};
