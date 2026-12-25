import type { Market } from "../market";
import type { Outcome } from "./rules";
import { suspectedSplit } from "../short-term/spike";

export interface Opportunity { ticker: string; startDate: string; peakDate: string; gain: number; captured: boolean; reason: string | null }
export interface MissedReport { horizonSessions: number; targetGain: number; opportunities: number; captured: number; missed: Opportunity[]; unverifiable: number }

/**
 * After-the-fact census of moves a researcher could have caught: a stock whose close rose by at least `targetGain`
 * within `horizonSessions` of a starting close. Hindsight is used only to review finished windows, never as a signal.
 * Windows containing a price jump that looks like a stock split are set aside as unverifiable rather than counted as gains.
 * `startIndexes` limits the census (for a daily review: the single window that finished today).
 */
export function missedOpportunities(market: Market, outcomes: readonly Outcome[], horizonSessions: number, targetGain: number,
  options: { startIndexes?: readonly number[]; reasonAt?: (ticker: string, date: string) => string | undefined; exclude?: ReadonlySet<string> } = {}): MissedReport {
  const { sessions, tickers, series } = market;
  const held = new Map<string, Array<[string, string]>>();
  for (const o of outcomes) { const list = held.get(o.ticker) ?? []; list.push([o.entryDate, o.exitDate ?? "9999-12-31"]); held.set(o.ticker, list); }
  const lastStart = sessions.length - 1 - horizonSessions;
  const report: MissedReport = { horizonSessions, targetGain, opportunities: 0, captured: 0, missed: [], unverifiable: 0 };
  const scan = (ti: number, s: number): boolean => {
    const { o, c } = series[ti]!, base = c[s]!;
    if (!(base > 0)) return false;
    let peak = -Infinity, peakAt = -1, last = base;
    for (let k = s + 1; k <= s + horizonSessions; k++) {
      const close = c[k]!;
      if (Number.isNaN(close)) continue;
      if (suspectedSplit(last, o[k]!)) { report.unverifiable++; return false; }
      last = close;
      if (close > peak) { peak = close; peakAt = k; }
    }
    if (peakAt < 0 || peak / base - 1 < targetGain) return false;
    const ticker = tickers[ti]!, startDate = sessions[s]!, peakDate = sessions[peakAt]!;
    const captured = (held.get(ticker) ?? []).some(([entry, exit]) => entry <= peakDate && exit > startDate);
    report.opportunities++;
    if (captured) report.captured++;
    else report.missed.push({ ticker, startDate, peakDate, gain: peak / base - 1, captured, reason: options.reasonAt?.(ticker, startDate) ?? null });
    return true;
  };
  for (let ti = 0; ti < tickers.length; ti++) {
    if (options.exclude?.has(tickers[ti]!)) continue;
    if (options.startIndexes) { for (const s of options.startIndexes) if (s >= 0 && s <= lastStart) scan(ti, s); continue; }
    // One opportunity per stock per window, so a single long rise is not counted once for every day it lasted.
    for (let s = 0; s <= lastStart; s++) if (scan(ti, s)) s += horizonSessions - 1;
  }
  report.missed.sort((a, b) => b.gain - a.gain || a.ticker.localeCompare(b.ticker));
  return report;
}
