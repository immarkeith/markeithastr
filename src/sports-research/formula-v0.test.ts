import { describe, expect, it } from "vitest";
import { V0_ROLE_BASELINES, evaluateV0, resolveContext } from "./formula-v0";

const r = (a: number, v = 1) => ({ abnormal_return: a, abnormal_volume: v });

describe("Version 0 inheritance", () => {
  it("inherits the role baseline exactly when no override exists", () => {
    expect(resolveContext("broadcaster")).toEqual(V0_ROLE_BASELINES.broadcaster);
  });
  it("event override changes only its own field and wins over league", () => {
    const p = resolveContext("apparel", { stage_weight: 1.2, evidence: "league study" }, { stage_weight: 1.5, evidence: "finals study" });
    expect(p.stage_weight).toBe(1.5);
    expect(p.horizon_sessions).toBe(V0_ROLE_BASELINES.apparel.horizon_sessions);
  });
  it("rejects an override without evidence", () => {
    expect(() => resolveContext("betting", { stage_weight: 2 })).toThrow("evidence");
  });
  it("broadcaster and apparel can respond differently to the same event", () => {
    expect(resolveContext("broadcaster").horizon_sessions).not.toBe(resolveContext("apparel").horizon_sessions);
  });
});

describe("Version 0 evaluation", () => {
  const p = resolveContext("broadcaster");
  it("returns no-signal with insufficient history, ignoring missing prices", () => {
    expect(evaluateV0(p, [r(0.01), null, r(0.02)], 2).outcome).toBe("no_signal");
  });
  it("returns no-signal when current volume is missing", () => {
    expect(evaluateV0(p, [r(0.01), r(0.02), r(0.03)], null).reason).toBe("missing current volume");
  });
  it("matches a hand calculation: 3/3 positive, volume ratio 2 → confidence 1", () => {
    const e = evaluateV0(p, [r(0.01), r(0.02), r(0.03)], 2);
    expect(e).toMatchObject({ outcome: "signal", confidence: "1.000000", horizon_sessions: 3 });
  });
  it("matches a hand calculation: 2/4 positive, ratio 1 → 0.5×0.75 = 0.375, no signal", () => {
    const e = evaluateV0(p, [r(0.02), r(0.01), r(-0.005), r(-0.001)], 1);
    expect(e).toMatchObject({ outcome: "no_signal", confidence: "0.375000" });
  });
});
