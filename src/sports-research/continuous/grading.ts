export const SHRINKAGE_K = 2;

export interface Stats { n: number; mean: number; std: number; profitFactor: number | null }

export function stats(values: number[]): Stats {
  const n = values.length;
  if (n === 0) return { n: 0, mean: 0, std: 0, profitFactor: null };
  const mean = values.reduce((a, b) => a + b, 0) / n;
  const variance = n > 1 ? values.reduce((a, v) => a + (v - mean) ** 2, 0) / (n - 1) : 0;
  const wins = values.filter((v) => v > 0).reduce((a, b) => a + b, 0);
  const losses = -values.filter((v) => v < 0).reduce((a, b) => a + b, 0);
  return { n, mean, std: Math.sqrt(variance), profitFactor: losses > 0 ? wins / losses : wins > 0 ? Infinity : null };
}

/** Empirical Bayes shrinkage: n/(n+k)·local + k/(n+k)·parent. With n = 0 the parent is fully borrowed. */
export function blend(local: Stats, parentMean: number, k = SHRINKAGE_K): number {
  return (local.n / (local.n + k)) * local.mean + (k / (local.n + k)) * parentMean;
}

/** Setup-wide → company role → ticker, each layer borrowing from the one above. */
export function hierarchicalMean(global: Stats, role: Stats, ticker: Stats): number {
  return blend(ticker, blend(role, global.mean));
}

/** Percentile grade (0–100) against the prior comparable distribution; ties count half. */
export function curvedGrade(score: number, distribution: number[]): number | null {
  if (distribution.length === 0) return null;
  let below = 0;
  for (const value of distribution) below += value < score ? 1 : value === score ? 0.5 : 0;
  return (100 * below) / distribution.length;
}

export interface GateResult { gate1: boolean; gate2: boolean | null; qualified: boolean; reason: string }

/** Conjunctive dual gate: the absolute floor is checked first and a top grade can never compensate for failing it. */
export function dualGate(expectedNet: number, profitFactor: number | null, grade: number | null, floor = 0.0025, minGrade = 80): GateResult {
  if (!(expectedNet > floor)) return { gate1: false, gate2: null, qualified: false, reason: "gate1_expected_net_below_floor" };
  if (profitFactor === null || !(profitFactor > 1)) return { gate1: false, gate2: null, qualified: false, reason: "gate1_profit_factor_not_above_one" };
  if (grade === null) return { gate1: true, gate2: null, qualified: false, reason: "gate2_grade_distribution_insufficient" };
  if (grade < minGrade) return { gate1: true, gate2: false, qualified: false, reason: "gate2_below_top_quintile" };
  return { gate1: true, gate2: true, qualified: true, reason: "qualified" };
}
