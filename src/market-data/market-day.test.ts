import { describe, expect, it } from "vitest";
import { dayPasses, duePasses, planDay } from "./market-day.js";

// Winter: 9:30 AM Eastern is 14:30 UTC.
const session = { date: "2026-12-31", open: "09:30", close: "16:00" }, at = (hhmm: string) => new Date(`2026-12-31T${hhmm}:00Z`);
const times = (passes: number[]) => passes.map((t) => new Date(t).toISOString().slice(11, 16));

describe("trading day timetable", () => {
  it("pulls every fifteen minutes from 9:47 AM until the closing bar is available on SIP at 4:17 PM", () => {
    const passes = times(dayPasses(session));
    expect(passes).toHaveLength(27);
    expect([passes[0], passes[1], passes.at(-1)]).toEqual(["14:47", "15:02", "21:17"]);
  });
  it("follows early closes and daylight saving from the exchange calendar", () => {
    expect(times(dayPasses({ ...session, close: "13:00" })).at(-1)).toBe("18:17");
    expect(times(dayPasses({ date: "2026-07-01", open: "09:30", close: "16:00" }))[0]).toBe("13:47");
  });
  it("one early start covers the whole day", () => {
    const plan = planDay(session, at("13:02"));
    expect(plan.follow && times(plan.passes)).toEqual(times(dayPasses(session)));
    expect(plan.follow && new Date(plan.reconcileAt).toISOString()).toBe("2026-12-31T21:30:00.000Z");
  });
  it("a late start collects at once, then keeps to the clock", () => {
    const plan = planDay(session, at("20:35"));
    expect(plan.follow && times(plan.passes)).toEqual(["20:35", "20:47", "21:02", "21:17"]);
  });
  it("does not wait on a holiday, after the last pass, or through the night", () => {
    expect(planDay(undefined, at("15:00")).follow).toBe(false);
    expect(planDay(session, at("21:18")).follow).toBe(false);
    expect(planDay(session, at("05:00")).follow).toBe(false);
  });
  it("a slow pass costs its neighbours one catch-up, not a pile of repeats", () => {
    expect(times(duePasses(dayPasses(session).slice(1), at("15:40").getTime())).slice(0, 2)).toEqual(["15:32", "15:47"]);
  });
});
