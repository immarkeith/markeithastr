import { addUtcDays } from "../../market-data/calendar";
import type { Market, Series } from "../market";
import { buildCurve, type ResearchTrade } from "../curve";
import type { Observe } from "../universal/audits";

/** Short-Term Spike V1 starter hypothesis. Every value is part of the saved formula version; change any of them and it is a new version. */
export const SPIKE_V1 = {
  key: "short-term-spike:walk-forward:v1",
  version: "short-term-spike-v1",
  marketTicker: "SPY",
  weights: { M: 0.30, V: 0.25, H: 0.20, B: 0.15, R: 0.10 },
  warmupSessions: 30,
  minPrice: 3,
  minVolume: 50_000,
  minRelativeVolume: 1.5,
  minAtrPct: 0.015,
  minMomentumAcceleration: 0.01,
  scoreThreshold: 68,
  minPriorOutcomes: 2,
  initialStopAtr: 2,
  extensionStopAtr: 1.2,
  breakevenLock: 1.001,
  checkpointCalendarDays: 3,
  slippagePerSide: 0.0005,
  splitLookbackSessions: 20,
} as const;
export type SpikeConfig = typeof SPIKE_V1;

const SPLIT_FACTORS = [2, 3, 4, 5, 8, 10, 15, 20, 25, 30, 40, 50].flatMap((f) => [f, 1 / f]).concat([1.5, 2 / 3]);
/** Raw unadjusted prices: an overnight ratio sitting on a common split factor is treated as a corporate action, never as a gain or loss. */
export function suspectedSplit(prevClose: number, open: number): boolean {
  const ratio = open / prevClose;
  if (!Number.isFinite(ratio) || (ratio > 0.72 && ratio < 1.45)) return false;
  return SPLIT_FACTORS.some((f) => Math.abs(ratio / f - 1) <= 0.03);
}

const clip = (v: number) => Math.min(100, Math.max(0, v));

export interface SpikeIndicators { atr: Float64Array; rvol: Float64Array; mom: Float64Array; breakout: Float64Array; ret5: Float64Array; sma5: Float64Array; splitNear: Uint8Array }

/** Causal only: index i reads sessions ≤ i. An absent bar anywhere in a window leaves NaN; nothing is filled in. */
export function spikeIndicators(s: Series, splitLookback: number = SPIKE_V1.splitLookbackSessions): SpikeIndicators {
  const n = s.c.length;
  const col = () => new Float64Array(n).fill(NaN);
  const atr = col(), rvol = col(), mom = col(), breakout = col(), ret5 = col(), sma5 = col();
  const tr = col(), split = new Uint8Array(n), splitNear = new Uint8Array(n);
  for (let i = 1; i < n; i++) {
    const pc = s.c[i - 1]!, h = s.h[i]!, l = s.l[i]!;
    tr[i] = Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc));
    if (suspectedSplit(pc, s.o[i]!)) split[i] = 1;
  }
  const windowMean = (x: Float64Array, i: number, len: number) => {
    if (i - len + 1 < 0) return NaN;
    let sum = 0;
    for (let k = i - len + 1; k <= i; k++) sum += x[k]!;
    return sum / len;
  };
  for (let i = 0; i < n; i++) {
    const c = s.c[i]!;
    atr[i] = windowMean(tr, i, 14);
    const avgVol = windowMean(s.v, i, 20);
    rvol[i] = avgVol > 0 ? s.v[i]! / avgVol : NaN;
    sma5[i] = windowMean(s.c, i, 5);
    if (i >= 10) mom[i] = (c / s.c[i - 3]! - 1) - 0.3 * (c / s.c[i - 10]! - 1);
    if (i >= 5) ret5[i] = c / s.c[i - 5]! - 1;
    if (i >= 19) {
      let hi = -Infinity, lo = Infinity, ok = true;
      for (let k = i - 19; k <= i; k++) {
        const h = s.h[k]!, l = s.l[k]!;
        if (Number.isNaN(h) || Number.isNaN(l)) { ok = false; break; }
        hi = Math.max(hi, h); lo = Math.min(lo, l);
      }
      if (ok) {
        const prox = Math.min(1, Math.max(0, (c - lo) / Math.max(hi - lo, 1e-4)));
        const pos = Math.min(1, Math.max(0, (c - s.l[i]!) / Math.max(s.h[i]! - s.l[i]!, 1e-4)));
        breakout[i] = 0.5 * prox + 0.5 * pos;
      }
    }
    for (let k = Math.max(1, i - splitLookback + 1); k <= i; k++) if (split[k]) { splitNear[i] = 1; break; }
  }
  return { atr, rvol, mom, breakout, ret5, sma5, splitNear };
}

export interface SpikeFactors { M: number; V: number; H: number | null; B: number; R: number }
/** H is the stock's own matured win rate. With too few prior outcomes it is omitted and the other weights renormalised; it is never assumed neutral. */
export function spikeScore(f: SpikeFactors, w: SpikeConfig["weights"] = SPIKE_V1.weights): number {
  const base = w.M * f.M + w.V * f.V + w.B * f.B + w.R * f.R;
  return f.H === null ? base / (1 - w.H) : base + w.H * f.H;
}

interface OpenTrade extends ResearchTrade { e: number; ti: number; stop: number; peak: number; pending: string | null; checkpointTarget: string }

export function runSpikeReplay(market: Market, cfg: SpikeConfig = SPIKE_V1, observe?: Observe) {
  const { sessions, tickers, series } = market;
  const mi = tickers.indexOf(cfg.marketTicker);
  if (mi < 0) throw new Error("Market benchmark bars missing");
  const spy = series[mi]!;
  const ind = series.map((s) => spikeIndicators(s, cfg.splitLookbackSessions));
  const spyRet5 = ind[mi]!.ret5;
  const slip = cfg.slippagePerSide;
  const attrition: Record<string, number> = {};
  const bump = (reason: string) => { attrition[reason] = (attrition[reason] ?? 0) + 1; };
  const outcomes: Array<{ wins: number; n: number }> = tickers.map(() => ({ wins: 0, n: 0 }));
  const holding = new Uint8Array(tickers.length);
  const trades: OpenTrade[] = [];
  let open: OpenTrade[] = [];

  const finish = (t: OpenTrade, date: string, price: number, reason: string) => {
    t.marks.push([date, price, price * (1 - slip)]);
    t.exitDate = date; t.exitPrice = price; t.exitReason = reason; t.status = "closed";
    t.grossReturn = price / t.entryPrice - 1;
    t.netReturn = (price * (1 - slip)) / (t.entryPrice * (1 + slip)) - 1;
    const o = outcomes[t.ti]!; o.n++; if (t.netReturn > 0) o.wins++;
    holding[t.ti] = 0;
  };
  const unresolved = (t: OpenTrade, reason: string) => { t.status = "unresolved"; t.exitReason = reason; holding[t.ti] = 0; };

  /** Returns true while the trade stays open after session k. */
  const step = (t: OpenTrade, k: number): boolean => {
    const s = series[t.ti]!, date = sessions[k]!;
    const o = s.o[k]!, h = s.h[k]!, l = s.l[k]!, c = s.c[k]!;
    if (Number.isNaN(c)) { unresolved(t, "missing_bar_unresolved"); return false; }
    if (k > t.e && suspectedSplit(s.c[k - 1]!, o)) { unresolved(t, "suspected_split_unresolved"); return false; }
    t.sessions++;
    if (k > t.e) {
      if (t.pending) { finish(t, date, o, t.pending); return false; }
      if (o <= t.stop) { finish(t, date, o, t.extended ? "tightened_stop_gap_open" : "initial_stop_gap_open"); return false; }
    }
    if (l <= t.stop) { finish(t, date, t.stop, t.extended ? "tightened_stop_touch" : "initial_stop_touch"); return false; }
    t.marks.push([date, c, c * (1 - slip)]);
    t.peak = Math.max(t.peak, h);
    const atr = ind[t.ti]!.atr[k]!;
    if (!t.extended && date >= t.checkpointTarget) {
      t.checkpointDate = date;
      const avg = ind[t.ti]!.sma5[k]!;
      if (Number.isNaN(avg)) t.pending = "checkpoint_momentum_missing";
      else if (c > t.entryPrice && c >= avg) {
        // Past the suggested hold: stay in, but the stop tightens at once and never loosens.
        t.extended = true; t.activationDate = date;
        t.stop = Math.max(t.stop, t.entryPrice * cfg.breakevenLock, Number.isNaN(atr) ? -Infinity : t.peak - cfg.extensionStopAtr * atr);
      } else t.pending = "checkpoint_momentum_not_healthy";
    } else if (t.extended && !Number.isNaN(atr)) t.stop = Math.max(t.stop, t.peak - cfg.extensionStopAtr * atr);
    return true;
  };

  for (let si = cfg.warmupSessions; si < sessions.length - 1; si++) {
    open = open.filter((t) => step(t, si));
    const date = sessions[si]!, nextDate = sessions[si + 1]!;
    const market5 = spyRet5[si]!;
    for (let ti = 0; ti < tickers.length; ti++) {
      const s = series[ti]!, x = ind[ti]!;
      const c = s.c[si]!;
      if (Number.isNaN(c)) continue;
      const atr = x.atr[si]!, rvol = x.rvol[si]!, mom = x.mom[si]!, b = x.breakout[si]!, r5 = x.ret5[si]!;
      if ([atr, rvol, mom, b, r5, market5].some(Number.isNaN)) { bump("indicator_history_missing"); continue; }
      if (c < cfg.minPrice || s.v[si]! < cfg.minVolume || rvol < cfg.minRelativeVolume || atr / c < cfg.minAtrPct) { bump("liquidity_or_activity_filter"); continue; }
      if (mom <= cfg.minMomentumAcceleration || c <= s.o[si]!) { bump("no_upward_acceleration"); continue; }
      if (x.splitNear[si]) { bump("suspected_split_in_lookback"); continue; }
      const prior = outcomes[ti]!;
      const factors: SpikeFactors = {
        M: clip((mom / 0.10) * 100), V: clip((rvol / 3) * 100),
        H: prior.n >= cfg.minPriorOutcomes ? (prior.wins / prior.n) * 100 : null,
        B: clip(b * 100), R: clip(((r5 - market5 + 0.05) / 0.15) * 100),
      };
      const score = spikeScore(factors, cfg.weights);
      // The optional observer only listens: it records each decision for the daily audits and cannot change one.
      if (score < cfg.scoreThreshold) { bump("score_below_threshold"); observe?.({ ticker: tickers[ti]!, date, qualified: false, bought: false, reason: "score_below_threshold" }); continue; }
      const heldBack = (reason: string) => { bump(reason); observe?.({ ticker: tickers[ti]!, date, qualified: true, bought: false, reason, score }); };
      if (holding[ti]) { heldBack("qualified_already_holding"); continue; }
      const entry = s.o[si + 1]!;
      if (Number.isNaN(entry)) { heldBack("missing_next_session_bar_unresolved"); continue; }
      if (suspectedSplit(c, entry)) { heldBack("suspected_split_at_entry"); continue; }
      observe?.({ ticker: tickers[ti]!, date, qualified: true, bought: true, reason: "bought", score });
      bump(factors.H === null ? "qualified_without_own_history" : "qualified_with_own_history");
      const stop = entry - cfg.initialStopAtr * atr;
      const trade: OpenTrade = {
        ticker: tickers[ti]!, signalDate: date, entryDate: nextDate, entryPrice: entry, initialStop: stop,
        checkpointDate: null, exitDate: null, exitPrice: null, exitReason: "open_at_data_end", status: "open",
        extended: false, activationDate: null, sessions: 0, grossReturn: 0, netReturn: 0, score, marks: [],
        e: si + 1, ti, stop, peak: entry, pending: null, checkpointTarget: addUtcDays(nextDate, cfg.checkpointCalendarDays),
      };
      holding[ti] = 1; trades.push(trade); open.push(trade);
    }
  }
  const last = sessions.length - 1;
  open = open.filter((t) => t.e > last || step(t, last));
  for (const t of open) {
    const mark = t.marks.at(-1);
    if (!mark) { t.status = "unresolved"; t.exitReason = "no_marked_session"; continue; }
    t.grossReturn = mark[1] / t.entryPrice - 1;
    t.netReturn = mark[2] / (t.entryPrice * (1 + slip)) - 1;
  }
  const marketClose = (date: string) => { const v = spy.c[sessions.indexOf(date)]; return v === undefined || Number.isNaN(v) ? null : v; };
  const closeByDate = new Map(sessions.map((d, i) => [d, spy.c[i]!]));
  const curve = buildCurve(trades, sessions, (d) => { const v = closeByDate.get(d); return v === undefined || Number.isNaN(v) ? null : v; }, slip);
  void marketClose;
  return { trades: trades as ResearchTrade[], attrition, ...curve };
}
