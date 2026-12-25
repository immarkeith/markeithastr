/**
 * Rules every researcher is held to. A changed number is a new rules version, so earlier grades stay explainable.
 * Every number here is a provisional starting benchmark, deliberately low and inclusive: it decides how much weight a result
 * gets and when an audit is raised, never which stocks may be researched. Nothing here approves live trading.
 */
export const UNIVERSAL_RULES = {
  version: "universal-v2",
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
  repeatedQualificationEvents: 3,
  /** Qualifying days this close together are one qualification event. */
  qualificationGapSessions: 5,
  /** Market mood at entry: the benchmark's change over this many sessions, known through the prior close. */
  regimeLookbackSessions: 63,
  regimeBand: 0.05,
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
