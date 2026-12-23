import { describe, expect, it } from "vitest";
import {
  addUtcDays,
  completedSessions,
  easternDate,
  easternDateTimeToUtc,
} from "./calendar.js";

describe("exchange session timing", () => {
  it("handles Eastern daylight-saving and standard-time closes correctly", () => {
    expect(easternDateTimeToUtc("2026-07-01", "16:00").toISOString()).toBe("2026-07-01T20:00:00.000Z");
    expect(easternDateTimeToUtc("2026-12-01", "16:00").toISOString()).toBe("2026-12-01T21:00:00.000Z");
  });

  it("waits for the settlement buffer after an early close", () => {
    const sessions = [{ date: "2026-11-27", open: "09:30", close: "13:00" }];
    expect(completedSessions(sessions, new Date("2026-11-27T18:14:00Z"))).toEqual([]);
    expect(completedSessions(sessions, new Date("2026-11-27T18:15:00Z"))).toEqual(sessions);
  });

  it("excludes weekends because only exchange-supplied sessions are accepted", () => {
    const sessions = completedSessions([
      { date: "2026-11-27", open: "09:30", close: "13:00" },
      { date: "2026-11-30", open: "09:30", close: "16:00" },
    ], new Date("2026-12-01T00:20:00Z"));
    expect(sessions.map((session) => session.date)).toEqual(["2026-11-27", "2026-11-30"]);
    expect(easternDate(new Date("2026-12-01T00:20:00Z"))).toBe("2026-11-30");
  });

  it("advances dates without local-time drift", () => {
    expect(addUtcDays("2026-11-25", 1)).toBe("2026-11-26");
    expect(addUtcDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});
