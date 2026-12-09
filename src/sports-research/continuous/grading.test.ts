import { describe, expect, it } from "vitest";
import { blend, curvedGrade, dualGate, hierarchicalMean, stats } from "./grading";

describe("curved grading and point-in-time hierarchical borrowing", () => {
  it("matches hand-calculated shrinkage weights n/(n+k)", () => {
    const local = stats([0.1, 0.2]);
    expect(blend(local, 0.05)).toBeCloseTo(0.1);
    expect(hierarchicalMean(stats([0.02, 0.04]), stats([0.06, 0.08]), local)).toBeCloseTo(0.1);
  });

  it("uses empirical percentiles with ties counting half", () => {
    expect(curvedGrade(0.1, [0.05, 0.1, 0.2, 0.3])).toBe(37.5);
    expect(curvedGrade(0.1, [])).toBeNull();
  });

  it("never lets a high curved grade override the absolute profitability gate", () => {
    expect(dualGate(0.0025, 3, 100)).toMatchObject({ qualified: false, reason: "gate1_expected_net_below_floor" });
    expect(dualGate(0.01, 1, 100)).toMatchObject({ qualified: false, reason: "gate1_profit_factor_not_above_one" });
    expect(dualGate(0.01, 2, 79.9)).toMatchObject({ qualified: false, reason: "gate2_below_top_quintile" });
    expect(dualGate(0.01, 2, 80)).toMatchObject({ qualified: true, reason: "qualified" });
  });

  it("keeps sample statistics and profit factor exact enough for the gates", () => {
    const result = stats([0.03, -0.01]);
    expect(result).toMatchObject({ n: 2, profitFactor: 3 });
    expect(result.mean).toBeCloseTo(0.01);
    expect(stats([])).toMatchObject({ n: 0, profitFactor: null });
  });
});
