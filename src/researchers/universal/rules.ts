/**
 * Rules every researcher is held to. A changed number is a new rules version, so earlier grades stay explainable.
 * Every number here is a provisional starting benchmark, deliberately low and inclusive: it decides how much weight a result
 * gets and when an audit is raised, never which stocks may be researched. Nothing here approves live trading.
 */
export const UNIVERSAL_RULES = {
  version: "universal-v3",
  /** Starting benchmark: a trade should beat what this yearly rate earns over the time it was actually held. A researcher may test its own. */
  annualHurdle: 0.10,
  sessionsPerYear: 252,
  /** Finished trades for a preliminary formula grade. Every measure is reported from the first trade. */
  minTradesForGrade: 30,
  /** Second check only: share of comparable formulas a formula must be in the top of. */
  peerTopShare: 0.20,
  /** Unseen results in one stock before a figure is shown as preliminary (with its likely range). Earlier results are still collected. */
  preliminaryOutcomesPerStock: 5,
  /** Unseen results in one stock that count as stronger evidence: the least that can take a stock away from another version. Not a research gate. */
  strongerEvidenceOutcomes: 30,
  /** Width of the likely range around a measured share (1.96 = 95%). */
  uncertaintyZ: 1.96,
  /** Audit triggers only, never a trade or research exclusion. */
  delayedPurchaseSessions: 21,
  /** Two months: the same audit, marked formal. It runs beside the one-month audit and also never blocks a trade or a stock. */
  formalAuditSessions: 42,
  repeatedQualificationEvents: 3,
  /** Qualifying days this close together are one qualification event. */
  qualificationGapSessions: 5,
  /** Market mood at entry: the benchmark's change over this many sessions, known through the prior close. */
  regimeLookbackSessions: 63,
  regimeBand: 0.05,
  /**
   * Discovery: what a researcher investigates beyond its reference move. A department starts at this share of its reference move;
   * each stock may then earn a lower floor of its own from how it has actually behaved. A learned floor only ever widens the search.
   */
  discoveryFloorShare: 0.5,
  /** A stock's own floor is this point in the spread of its past best gains over the department's holding time... */
  discoveryPercentile: 0.75,
  /** ...once it has this many finished windows; below that it keeps the department's starting floor. */
  discoveryMinWindows: 20,
  /** No floor goes below what a round trip costs plus the minimum for the holding time: a smaller move cannot be a profitable one. */
  roundTripCost: 0.001,
  /** This many rising closes in a row are "consecutive gains" whose total is weighed like a single move. */
  streakMinSessions: 3,
  /** Joint comparison: how much worse (as a share) a challenger's losses may be when its net result is clearly higher. */
  riskTolerance: 0.10,
} as const;
export type UniversalRules = typeof UNIVERSAL_RULES;

/** One finished or still-open recommendation, reduced to what grading needs. The formula's own score is deliberately absent. */
export interface Outcome {
  ticker: string;
  entryDate: string;
  exitDate: string | null;
  sessions: number;
  /** Net of costs, as a fraction (0.01 = 1%). */
  netReturn: number;
  status: "closed" | "open";
}

/** The net gain a trade held this many sessions has to beat: one day needs far less than three months. */
export function holdingHurdle(sessionsHeld: number, rules: UniversalRules = UNIVERSAL_RULES): number {
  if (!(sessionsHeld >= 0)) throw new Error("Holding time must be a non-negative number of sessions");
  return (1 + rules.annualHurdle) ** (Math.max(1, sessionsHeld) / rules.sessionsPerYear) - 1;
}
