import { describe, expect, it } from "vitest";
import { SPORTS_CATEGORIES, assertSameRecord, category, cleanupSelection, storageCapacity } from "./storage";

describe("Sports storage boundaries", () => {
  it("keeps scores and rankings in separate categories", () => {
    expect(SPORTS_CATEGORIES.scores).toBe("sports_formula_scores");
    expect(SPORTS_CATEGORIES.rankings).toBe("sports_formula_rankings");
    expect(new Set(Object.values(SPORTS_CATEGORIES)).size).toBe(14);
  });
  it("never selects permanent daily bars for research cleanup", () => {
    expect(() => category("daily_bars")).toThrow();
    expect(() => category("trades")).toThrow();
    expect(() => category("toString")).toThrow();
  });
  it("protects historical P&L from deletion", () => {
    expect(() => cleanupSelection("pnl", ["historical:session-1"], "cleanup")).toThrow("Historical P&L");
  });
  it("requires explicit keys rather than whole-category deletion", () => {
    expect(() => cleanupSelection("scores", [], "cleanup")).toThrow();
    expect(() => cleanupSelection("scores", [" "], "cleanup")).toThrow();
    expect(cleanupSelection("scores", ["v0-score", "v0-score"], "Remove scores only").keys).toEqual(["v0-score"]);
  });
  it("requires a reason and bounded manual selection", () => {
    expect(() => cleanupSelection("scores", ["v0-score"], "")).toThrow();
    expect(() => cleanupSelection("scores", Array.from({ length: 1001 }, (_, i) => String(i)), "cleanup")).toThrow();
  });
  it("preserves precise decimal evidence on retries without rewriting", () => {
    const stored = { id: "id", record_key: "v0", schema_version: 1, payload: { pnl: "12.34567890123456789", rank: 2 } };
    expect(() => assertSameRecord(stored, { rank: 2, pnl: "12.34567890123456789" }, 1)).not.toThrow();
    expect(() => assertSameRecord(stored, { rank: 2, pnl: "12.34567890123456788" }, 1)).toThrow("different evidence");
    expect(() => assertSameRecord(stored, stored.payload, 2)).toThrow();
  });
  it("pauses writes at the configured budget without pruning", () => {
    expect(storageCapacity(499, 500)).toEqual({ paused: false, remainingBytes: 1 });
    expect(storageCapacity(500, 500)).toEqual({ paused: true, remainingBytes: 0 });
    expect(storageCapacity(501, 500).paused).toBe(true);
  });
});