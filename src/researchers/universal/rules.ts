/**
 * Rules every researcher is held to. A changed number is a new rules version, so earlier grades stay explainable.
 * Nothing here approves live trading; that stays a separate, owner-authorised step.
 */
export const UNIVERSAL_RULES = {
  version: "universal-v1",
  /** A trade must beat what this yearly rate would earn over the time it was actually held. */
  annualHurdle: 0.10,
  sessionsPerYear: 252,
  /** Fewer finished trades than this is not enough to grade a formula. */
  minTradesForGrade: 30,
  /** Second check only: share of comparable formulas a formula must be in the top of. */
  peerTopShare: 0.20,
  /** Finished results a formula needs in one stock, on prices it had never seen, before its percentage there counts as validated. */
  minForwardOutcomesPerStock: 5,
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
