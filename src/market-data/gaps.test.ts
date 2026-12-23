import { describe, expect, it } from "vitest";
import { chunks, expectedCoverage, missingKeys } from "./gaps.js";
import { barKey } from "./types.js";

describe("historical gap coverage", () => {
  const sessions = [
    { date: "2026-11-25", open: "09:30", close: "16:00" },
    { date: "2026-11-27", open: "09:30", close: "13:00" },
  ];

  it("does not invent pre-listing expectations inside historical coverage", () => {
    const result = expectedCoverage([
      { ticker: "NEW", first_date: "2026-11-27", last_date: "2026-11-27" },
    ], sessions, "2026-11-27");
    expect([...result.keys]).toEqual([barKey("NEW", "2026-11-27")]);
  });

  it("checks every known ticker on forward catch-up sessions", () => {
    const result = expectedCoverage([
      { ticker: "OLD", first_date: "2020-07-27", last_date: "2026-11-25" },
    ], sessions.filter((session) => session.date === "2026-11-27"), "2026-11-25");
    expect([...result.keys]).toEqual([barKey("OLD", "2026-11-27")]);
  });

  it("reports only genuinely absent ticker/session pairs", () => {
    const missing = missingKeys(
      new Set([barKey("AAPL", "2026-11-27"), barKey("DIS", "2026-11-27")]),
      new Set([barKey("AAPL", "2026-11-27")]),
    );
    expect([...missing]).toEqual([barKey("DIS", "2026-11-27")]);
  });

  it("bounds symbol batches", () => {
    expect(chunks([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });
});
