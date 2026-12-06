import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { availableAsOf, validateHistory, type HistoryBundle } from "./history";

const bundle = JSON.parse(readFileSync(new URL("../../data/sports/history-commercial-v3.json", import.meta.url), "utf8")) as HistoryBundle;
const facts = (name: string) => bundle.facts.filter((fact) => fact.payload["source_key"] === `sports-history:v3:source:${name}`);

describe("cited commercial history", () => {
  it("validates five sources and eight independently cited commercial observations", () => {
    expect(() => validateHistory(bundle)).not.toThrow();
    expect(bundle.sources).toHaveLength(5);
    expect(bundle.facts).toHaveLength(8);
    expect(bundle.facts.map((fact) => fact.payload["relationship_type"])).toEqual(Array(8).fill("broadcasting"));
  });
  it("preserves the NBA July 24, 2024 announcement and three separate partners", () => {
    expect(facts("nba").map((fact) => fact.payload["from_entity"])).toEqual(["brand:espn", "brand:nbcuniversal", "company:amazon"]);
    expect(facts("nba").map((fact) => fact.payload["announced_date"])).toEqual(Array(3).fill("2024-07-24"));
    expect(facts("nba").map((fact) => fact.payload["announced_start_season"])).toEqual(Array(3).fill("2025-26"));
  });
  it("records the MLB May 13, 2021 deal as announced terms, not a perpetual right", () => {
    expect(facts("mlb")[0]?.payload).toMatchObject({ announced_date: "2021-05-13", announced_start_season: "2022", announced_end_season: "2028", operative_valid_to: null });
  });
  it("corrects the Olympic extension to March 13, 2025 and the 2033–2036 rights cycle", () => {
    expect(facts("ioc")[0]?.payload).toMatchObject({ announced_date: "2025-03-13", announced_start_season: "2033", announced_end_season: "2036" });
  });
  it("does not backfill today's WBD or Paramount ticker onto the 2016 NCAA observation", () => {
    expect(facts("ncaa").map((fact) => fact.payload["from_entity"])).toEqual(["brand:cbs-sports", "brand:turner-sports"]);
    expect(facts("ncaa").map((fact) => fact.payload["observed_tickers"])).toEqual([undefined, undefined]);
    expect(facts("ncaa")[0]?.payload["announced_date"]).toBe("2016-04-12");
  });
  it("records UFC's August 11, 2025 PSKY/TKO counterparties without implying ownership", () => {
    expect(facts("ufc")[0]?.payload).toMatchObject({ announced_date: "2025-08-11", observed_tickers: ["PSKY", "TKO"], term_years: 7, announced_start_season: "2026", relationship_type: "broadcasting" });
  });
  it("blocks replay for every observation whose intraday availability remains unverified", () => {
    for (const fact of bundle.facts) {
      expect(fact.payload["available_at"]).toBeNull();
      expect(availableAsOf({ ...fact.payload, first_seen_at: "2026-12-06T04:00:00Z" }, "2026-12-07T21:00:00Z", "retrospective")).toBe(false);
    }
  });
});