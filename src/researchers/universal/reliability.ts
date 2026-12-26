import type { Outcome } from "./rules";
import type { Regime } from "./regime";

/** Finished results in one stock (optionally one market mood). Counted from what happened, never from a formula's score. */
/** `sumSq` and `sumSessions` carry the spread of results and the time held, so a comparison can weigh uncertainty and holding time. */
export interface Tally { n: number; wins: number; sumNet: number; sumSq: number; sumSessions: number; averageLoss: number; worstLoss: number }
export interface CellRecord {
  ticker: string; regime: Regime | null;
  /** Results on history the formula was built on or that was already examined. */
  history: Tally;
  /** Results from trades entered after the formula was frozen: the only evidence it had not seen. */
  unseen: Tally;
}
export const cellKey = (ticker: string, regime: Regime | null) => (regime ? `${ticker}|${regime}` : ticker);
const empty = (): Tally => ({ n: 0, wins: 0, sumNet: 0, sumSq: 0, sumSessions: 0, averageLoss: 0, worstLoss: 0 });
/** Win rate: the share of finished recommendations that made money after costs. It is not predictive accuracy. */
export const winRate = (t: Tally) => (t.n ? t.wins / t.n : null);
export const averageNet = (t: Tally) => (t.n ? t.sumNet / t.n : null);
export function combine(a: Tally, b: Tally): Tally {
  const lossesA = a.n - a.wins, lossesB = b.n - b.wins, losses = lossesA + lossesB;
  return { n: a.n + b.n, wins: a.wins + b.wins, sumNet: a.sumNet + b.sumNet, sumSq: a.sumSq + b.sumSq, sumSessions: a.sumSessions + b.sumSessions,
    averageLoss: losses ? (a.averageLoss * lossesA + b.averageLoss * lossesB) / losses : 0, worstLoss: Math.min(a.worstLoss, b.worstLoss) };
}

/**
 * Every finished trade is counted from the first one, per stock and per stock in each market mood.
 * Trades entered after `frozenOn` are unseen evidence; everything earlier is examined history.
 */
export function reliabilityByStock(outcomes: readonly Outcome[], frozenOn: string, regimeAt?: (entryDate: string) => Regime | undefined): Map<string, CellRecord> {
  const cells = new Map<string, CellRecord>(), lossSum = new Map<Tally, number>();
  const add = (ticker: string, regime: Regime | null, o: Outcome) => {
    const key = cellKey(ticker, regime);
    let cell = cells.get(key);
    if (!cell) { cell = { ticker, regime, history: empty(), unseen: empty() }; cells.set(key, cell); }
    const t = o.entryDate > frozenOn ? cell.unseen : cell.history;
    t.n++; t.sumNet += o.netReturn; t.sumSq += o.netReturn ** 2; t.sumSessions += o.sessions;
    if (o.netReturn > 0) t.wins++;
    else {
      const sum = (lossSum.get(t) ?? 0) + o.netReturn;
      lossSum.set(t, sum); t.averageLoss = sum / (t.n - t.wins); t.worstLoss = Math.min(t.worstLoss, o.netReturn);
    }
  };
  for (const o of outcomes) {
    if (o.status !== "closed") continue;
    add(o.ticker, null, o);
    const regime = regimeAt?.(o.entryDate);
    if (regime) add(o.ticker, regime, o);
  }
  return cells;
}
