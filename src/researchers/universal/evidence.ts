import { UNIVERSAL_RULES, type UniversalRules } from "./rules";

/** How much a count of results can carry: still collecting, a preliminary figure, or the stronger-evidence milestone. None is proof. */
export type Evidence = "collecting" | "preliminary" | "stronger";
export const evidenceFor = (n: number, rules: UniversalRules = UNIVERSAL_RULES): Evidence =>
  n >= rules.strongerEvidenceOutcomes ? "stronger" : n >= rules.preliminaryOutcomesPerStock ? "preliminary" : "collecting";

export interface Range { low: number; high: number }
/** Likely range of the true share behind `successes` out of `n` (Wilson score interval): wide for a handful of results, narrow for many. */
export function likelyRange(successes: number, n: number, rules: UniversalRules = UNIVERSAL_RULES): Range | null {
  if (!(n > 0)) return null;
  const z2 = rules.uncertaintyZ ** 2, p = successes / n, scale = 1 + z2 / n;
  const middle = (p + z2 / (2 * n)) / scale, half = (rules.uncertaintyZ * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / scale;
  return { low: Math.max(0, middle - half), high: Math.min(1, middle + half) };
}
