import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { availableAsOf, importHistory, validateHistory, type HistoryBundle, type HistoryWriter } from "./history";
import { assertSameRecord, type SportsCategory, type StoredRecord, type Snapshot } from "./storage";

const starter = JSON.parse(readFileSync(new URL("../../data/sports/history-starter-v1.json", import.meta.url), "utf8")) as HistoryBundle;
const clone = () => structuredClone(starter);

class MemoryWriter implements HistoryWriter {
  rows = new Map<string, StoredRecord>();
  writes: SportsCategory[] = [];
  async get(category: SportsCategory, key: string) { return this.rows.get(`${category}:${key}`) ?? null; }
  async append(category: SportsCategory, key: string, payload: Snapshot) {
    const id = `${category}:${key}`, stored = this.rows.get(id);
    if (stored) { assertSameRecord(stored, payload, 1); return stored; }
    const row = { id, record_key: key, schema_version: 1, payload };
    this.rows.set(id, row); this.writes.push(category); return row;
  }
}

describe("reviewed historical evidence", () => {
  it("validates authentic dates without requiring game scores", () => {
    expect(() => validateHistory(starter)).not.toThrow();
    const events = starter.facts.filter((fact) => fact.category === "events");
    expect(events.map((fact) => fact.payload["occurred_date"])).toEqual(["2021-02-07", "2023-02-12", "2024-02-11", "2026-02-08"]);
    expect(events.every((fact) => fact.payload["occurred_at"] === null)).toBe(true);
  });
  it("rejects uncited relationships", () => {
    const bundle = clone();
    const relation = bundle.facts.find((fact) => fact.category === "relationships");
    if (!relation) throw new Error("Missing test relationship");
    relation.payload["source_key"] = "uncited";
    expect(() => validateHistory(bundle)).toThrow("cited source");
  });
  it("distinguishes Disney ownership from ESPN NFL commercial rights", () => {
    const relations = starter.facts.filter((fact) => fact.category === "relationships");
    expect(relations.map((fact) => fact.payload["relationship_type"])).toEqual(["ownership", "broadcasting"]);
    expect(relations[0]?.payload["ownership_percent"]).toBe("80");
    expect(relations[1]?.payload["ownership_percent"]).toBeUndefined();
  });
  it("rejects impossible dates rather than normalizing invented event dates", () => {
    const bundle = clone(), event = bundle.facts.find((fact) => fact.category === "events");
    if (!event) throw new Error("Missing test event");
    event.payload["occurred_date"] = "2021-02-30";
    expect(() => validateHistory(bundle)).toThrow("authentic date");
  });
  it("validates ticker transitions before importing historical facts", () => {
    const bundle = clone(), transition = bundle.facts.find((fact) => fact.payload["previous_ticker"] === "MODG");
    if (!transition) throw new Error("Missing test transition");
    transition.payload["successor_entity"] = "unrelated-company";
    expect(() => validateHistory(bundle)).toThrow("retain corporate identity");
  });
  it("does not backdate unknown availability or combine retrospective and prospective eligibility", () => {
    const known = { available_at: "2021-03-18T20:06:57.228Z", first_seen_at: "2026-12-05T03:00:00Z" };
    expect(availableAsOf(known, "2021-03-18T20:00:00Z", "retrospective")).toBe(false);
    expect(availableAsOf(known, "2021-03-19T20:00:00Z", "retrospective")).toBe(true);
    expect(availableAsOf(known, "2021-03-19T20:00:00Z", "prospective")).toBe(false);
    expect(availableAsOf({ ...known, available_at: null }, "2026-12-06T00:00:00Z", "retrospective")).toBe(false);
  });
  it("preserves first-seen timestamps on exact retries without writing P&L", async () => {
    const writer = new MemoryWriter();
    const first = await importHistory(starter, writer, 500000000, "2026-12-05T03:00:00Z");
    const second = await importHistory(starter, writer, 500000000, "2026-12-06T03:00:00Z");
    expect(first.appended).toBe(19);
    expect(second).toMatchObject({ appended: 0, unchanged: 19, pnl_created: 0 });
    expect([...writer.rows.values()].every((row) => row.payload["first_seen_at"] === "2026-12-05T03:00:00Z")).toBe(true);
    expect(writer.writes).not.toContain("pnl");
    expect(writer.writes).not.toContain("holdings");
  });
  it("rejects changed evidence before any new record is written", async () => {
    const writer = new MemoryWriter();
    await importHistory(starter, writer, 500000000, "2026-12-05T03:00:00Z");
    const changed = clone(), source = changed.sources[0];
    if (!source) throw new Error("Missing test source");
    changed.sources.unshift({ ...source, key: "new-source" });
    const fact = changed.facts[0];
    if (!fact) throw new Error("Missing test fact");
    fact.payload["occurred_date"] = "2021-02-08";
    await expect(importHistory(changed, writer, 500000000, "2026-12-06T03:00:00Z")).rejects.toThrow("different evidence");
    expect(writer.rows.size).toBe(19);
  });
});
describe("marquee calendar v2", () => {
  const calendar = JSON.parse(readFileSync(new URL("../../data/sports/history-calendar-v2.json", import.meta.url), "utf8")) as HistoryBundle;
  it("validates date-only milestones with unknown availability", () => {
    expect(() => validateHistory(calendar)).not.toThrow();
    expect(calendar.facts.every((f) => f.payload["occurred_at"] === null && f.payload["available_at"] === null)).toBe(true);
  });
});
