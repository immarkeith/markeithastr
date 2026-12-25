import { UNIVERSAL_RULES, holdingHurdle, type Outcome, type UniversalRules } from "./rules";

export interface TradeSummary {
  closed: number; wins: number; hitRate: number | null;
  averageNet: number | null; averageSessions: number | null;
  /** null when there are no losing trades to divide by. */
  profitFactor: number | null;
  sumWins: number; sumLosses: number;
  averageLoss: number; worstLoss: number;
}

export function summarize(outcomes: readonly Outcome[]): TradeSummary {
  const closed = outcomes.filter((o) => o.status === "closed");
  let wins = 0, sumWins = 0, sumLosses = 0, losses = 0, worstLoss = 0, sessions = 0;
  for (const o of closed) {
    sessions += o.sessions;
    if (o.netReturn > 0) { wins++; sumWins += o.netReturn; }
    else { losses++; sumLosses -= o.netReturn; worstLoss = Math.min(worstLoss, o.netReturn); }
  }
  const n = closed.length;
  return {
    closed: n, wins, hitRate: n ? wins / n : null,
    averageNet: n ? (sumWins - sumLosses) / n : null, averageSessions: n ? sessions / n : null,
    profitFactor: sumLosses > 0 ? sumWins / sumLosses : null, sumWins, sumLosses,
    averageLoss: losses ? -sumLosses / losses : 0, worstLoss,
  };
}

export type ProfitFailure = "not_enough_trades" | "net_return_not_positive" | "below_holding_period_hurdle" | "profit_factor_not_above_one" | "pl_curve_not_positive";
export interface ProfitCheck { pass: boolean; hurdle: number | null; failures: ProfitFailure[] }

/**
 * First check, absolute: positive net return, above the hurdle for the time actually held, profit factor above 1.0,
 * and a P&L curve that itself made money (average trades can look fine while the combined curve loses).
 */
export function profitCheck(s: TradeSummary, curveReturn: number | null = null, rules: UniversalRules = UNIVERSAL_RULES, minTrades: number = rules.minTradesForGrade): ProfitCheck {
  const failures: ProfitFailure[] = [];
  if (s.closed < minTrades || s.averageNet === null || s.averageSessions === null) return { pass: false, hurdle: null, failures: ["not_enough_trades"] };
  const hurdle = holdingHurdle(s.averageSessions, rules);
  if (s.averageNet <= 0) failures.push("net_return_not_positive");
  else if (s.averageNet <= hurdle) failures.push("below_holding_period_hurdle");
  if (s.sumLosses > 0 ? s.sumWins / s.sumLosses <= 1 : s.sumWins <= 0) failures.push("profit_factor_not_above_one");
  if (curveReturn !== null && curveReturn <= 0) failures.push("pl_curve_not_positive");
  return { pass: failures.length === 0, hurdle, failures };
}

/** How many times its own holding-period hurdle a formula earns per trade: comparable between a same-day and a three-month formula. */
export function edgeRatio(s: TradeSummary, rules: UniversalRules = UNIVERSAL_RULES): number | null {
  return s.averageNet === null || s.averageSessions === null ? null : s.averageNet / holdingHurdle(s.averageSessions, rules);
}

export type Letter = "A+" | "A" | "B" | "C" | "D" | "F";
export interface PeerCheck { pass: boolean; topShare: number | null; letter: Letter | null; peers: number }

/** Second check, relative: where a value stands among comparable ones. It ranks; it never proves profit or reliability. */
export function peerCheck(value: number | null, peers: readonly number[], rules: UniversalRules = UNIVERSAL_RULES): PeerCheck {
  if (value === null || !peers.length) return { pass: false, topShare: null, letter: null, peers: peers.length };
  const topShare = peers.filter((p) => p > value).length / peers.length;
  const letter: Letter = topShare < 0.05 ? "A+" : topShare < 0.10 ? "A" : topShare < 0.20 ? "B" : topShare < 0.40 ? "C" : topShare < 0.60 ? "D" : "F";
  return { pass: topShare < rules.peerTopShare, topShare, letter, peers: peers.length };
}

export type Verdict = "fails_profit_check" | "profitable_not_top_of_peers" | "passes_history_awaiting_unseen" | "validated_on_unseen";
export interface FormulaGrade { verdict: Verdict; history: ProfitCheck; peer: PeerCheck; unseen: ProfitCheck; summary: TradeSummary; edge: number | null }

/**
 * Both checks must pass on their own: no curve grade rescues a failed profit check, and a top peer rank alone proves nothing.
 * History a formula was built or tuned on can only earn "awaiting unseen"; the last step needs results from prices it had never seen.
 */
export function gradeFormula(input: {
  history: readonly Outcome[]; unseen: readonly Outcome[]; peerEdges: readonly number[];
  curveReturn?: number | null; unseenCurveReturn?: number | null; rules?: UniversalRules;
}): FormulaGrade {
  const rules = input.rules ?? UNIVERSAL_RULES;
  const summary = summarize(input.history), edge = edgeRatio(summary, rules);
  const history = profitCheck(summary, input.curveReturn ?? null, rules);
  const peer = peerCheck(edge, input.peerEdges, rules);
  const unseen = profitCheck(summarize(input.unseen), input.unseenCurveReturn ?? null, rules);
  const verdict: Verdict = !history.pass ? "fails_profit_check" : !peer.pass ? "profitable_not_top_of_peers" : !unseen.pass ? "passes_history_awaiting_unseen" : "validated_on_unseen";
  return { verdict, history, peer, unseen, summary, edge };
}
