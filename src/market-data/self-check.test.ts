import { describe,it,expect } from "vitest";
import { expectedReferenceTimes,missingReferenceTimes,resolvedReferenceTimes,sessionToCheck } from "./self-check.js";
describe("self check",()=>{
 it("does not require incomplete bars and allows collection grace",()=>{
  const s={date:"2026-12-24",open:"09:30",close:"13:00"};
  expect(expectedReferenceTimes(s,new Date("2026-12-24T14:49:00Z"))).toEqual([]);
  expect(expectedReferenceTimes(s,new Date("2026-12-24T14:50:00Z"))).toEqual(["2026-12-24T14:30:00.000Z"]);
  expect(expectedReferenceTimes(s,new Date("2026-12-24T20:00:00Z"))).toHaveLength(14);
 });
 it("reports gaps by key, not count",()=>expect(missingReferenceTimes(["2026-12-24T14:30:00.000Z","2026-12-24T14:45:00.000Z"],["2026-12-24T14:30:00Z"])).toEqual(["2026-12-24T14:45:00.000Z"]));
 it("never counts routine new bars as repairs",()=>{
  expect(resolvedReferenceTimes([],["a"])).toEqual([]);
  expect(resolvedReferenceTimes(["a","b"],["b","c"])).toEqual(["a"]);
  expect(resolvedReferenceTimes(["a"],["a"])).toEqual([]);
 });
 it("checks the previous session before today's first bar is due",()=>{
  const days=[{date:"2026-12-30",open:"09:30",close:"16:00"},{date:"2026-12-31",open:"09:30",close:"16:00"}];
  expect(sessionToCheck(days,new Date("2026-12-31T14:49:00Z"))?.date).toBe("2026-12-30");
  expect(sessionToCheck(days,new Date("2026-12-31T14:50:00Z"))?.date).toBe("2026-12-31");
 });
});
