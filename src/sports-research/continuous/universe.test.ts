import { describe, expect, it } from "vitest";
import type { UniverseMember } from "./types";
import { activeRoleExposures, validateUniverse } from "./universe";

const member: UniverseMember = {
  ticker: "TEST", role: "betting", eligibleFrom: "2020-01-01", eligibleTo: null, basis: "hypothetical test fixture",
  roles: [
    { role: "betting", primary: true, eligibleFrom: "2020-01-01", eligibleTo: null, basis: "fixture primary" },
    { role: "venue", primary: false, eligibleFrom: "2024-01-01", eligibleTo: "2025-01-01", basis: "fixture dated expansion" },
    { role: "broadcaster", primary: false, eligibleFrom: "2025-06-01", eligibleTo: null, basis: "fixture later expansion" },
  ],
};

describe("dynamic non-exclusive universe roles", () => {
  it("evaluates dated secondary exposures without rewriting the primary role", () => {
    expect(activeRoleExposures(member, "2023-12-31").map((role) => role.role)).toEqual(["betting"]);
    expect(activeRoleExposures(member, "2024-06-01").map((role) => role.role)).toEqual(["betting", "venue"]);
    expect(activeRoleExposures(member, "2025-06-01").map((role) => role.role)).toEqual(["betting", "broadcaster"]);
  });

  it("requires unique tickers and one evidenced primary classification", () => {
    expect(() => validateUniverse([member, member])).toThrow("Duplicate universe ticker");
    expect(() => validateUniverse([{ ...member, roles: [{ ...member.roles![1]!, primary: false }] }])).toThrow("Exactly one primary role");
    expect(() => validateUniverse([{ ...member, basis: "" }])).toThrow("Universe basis missing");
  });
});
