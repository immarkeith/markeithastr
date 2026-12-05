import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { successorTickerAsOf, validateTransition, type TickerTransition } from "./entity-history";
import type { HistoryBundle } from "../sports-research/history";

const bundle = JSON.parse(readFileSync(new URL("../../data/sports/history-starter-v1.json", import.meta.url), "utf8")) as HistoryBundle;
function transition(previousTicker: string): TickerTransition {
  const fact = bundle.facts.find((fact) => fact.payload["previous_ticker"] === previousTicker);
  if (!fact) throw new Error("Missing cited transition");
  return fact.payload as unknown as TickerTransition;
}
describe("historical ticker continuity", () => {
  it("preserves PARA history and resolves PSKY only from the August 7, 2025 merger", () => {
    const t = transition("PARA");
    expect(t.transition_type).toBe("merger_successor");
    expect(successorTickerAsOf(t, "2025-08-06")).toBeNull();
    expect(successorTickerAsOf(t, "2025-08-07")).toBe("PSKY");
    expect(t.previous_ticker).toBe("PARA");
  });
  it("retains one corporate identity for MODG and CALY with January 16, 2026 boundary", () => {
    const t = transition("MODG");
    expect(t.predecessor_entity).toBe(t.successor_entity);
    expect(successorTickerAsOf(t, "2026-01-15")).toBeNull();
    expect(successorTickerAsOf(t, "2026-01-16")).toBe("CALY");
    expect(t.previous_ticker).toBe("MODG");
  });
  it("does not collapse a merger into an ordinary same-issuer rename", () => {
    expect(() => validateTransition({ ...transition("PARA"), transition_type: "rename" })).toThrow("retain corporate identity");
  });
});