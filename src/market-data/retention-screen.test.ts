import { describe, expect, it } from "vitest";
import { RETENTION_RULES, baselineAt, dayStates, emptyBaseline, estimateDetailBytes, screenReasons, updateRetention, waterfall, type ScreenBaseline, type ScreenGroup, type UniverseRow } from "./retention-screen.js";

const base: ScreenBaseline = { prevClose: 50, avgVolume20: 100_000, avgDollarVolume20: 5_000_000, high63: 52, close63: 45, sma50: 48, close5: 49, marketRet63: 5 };
const flat = { open: 50, high: 50.2, low: 49.8, price: 50, volume: 20_000 };
const row = (ticker: string, over: Partial<UniverseRow> = {}): UniverseRow => ({ ticker, as_of: "2026-12-17", baseline: base, retained: false, automatic: false, reasons: [], first_qualified: null, last_qualified: null, ...over });

describe("worth-a-second-look retention screen", () => {
  it("is far looser than a buy signal: a quiet stock near its quarterly high is kept by Long-Term only", () => {
    expect(screenReasons(base, flat)).toEqual(["long-term"]);
  });
  it("lets a stock qualify for several researchers at once", () => {
    expect(screenReasons(base, { open: 51, high: 54, low: 50.8, price: 53.8, volume: 300_000 })).toEqual(["long-term", "short-term", "popular", "day-2-day"]);
  });
  it("keeps a gate shut when its input is missing instead of scoring it neutral", () => {
    expect(screenReasons(emptyBaseline(), flat)).toEqual([]);
    expect(screenReasons({ ...base, high63: null }, flat)).not.toContain("long-term");
  });
  it("excludes illiquid, far-below-high and sub-dollar stocks from Long-Term", () => {
    expect(screenReasons({ ...base, avgVolume20: 20_000 }, flat)).not.toContain("long-term");
    expect(screenReasons({ ...base, high63: 70 }, flat)).not.toContain("long-term");
    expect(screenReasons({ ...base, prevClose: 0.5 }, { open: 0.5, high: 0.6, low: 0.4, price: 0.5, volume: 1e7 })).toEqual([]);
  });
  it("owner example: 400 Long-Term names with 80 already in BYOB or Sports give 435 unique, not 515", () => {
    const byob = Array.from({ length: 15 }, (_, i) => `B${i}`), sports = Array.from({ length: 100 }, (_, i) => `S${i}`);
    const longTerm = [...byob.slice(0, 10), ...sports.slice(0, 70), ...Array.from({ length: 320 }, (_, i) => `L${i}`)];
    const result = waterfall({ byob, sports, "long-term": longTerm });
    expect(result.unique).toHaveLength(435);
    expect(result.rows).toEqual([{ group: "byob", count: 15, added: 15, cumulative: 15 }, { group: "sports", count: 100, added: 100, cumulative: 115 }, { group: "long-term", count: 400, added: 320, cumulative: 435 }]);
  });
  it("stores one copy of a stock however many researchers select it", () => {
    const q = new Map<string, ScreenGroup[]>([["NVDA", ["byob", "long-term", "popular"]], ["NKE", ["sports", "long-term"]]]);
    const result = updateRetention([], q, "2026-12-18");
    expect(result.retained).toEqual(["NKE", "NVDA"]);
    expect(result.rows.find((r) => r.ticker === "NVDA")).toMatchObject({ retained: true, automatic: true, reasons: ["byob", "long-term", "popular"], first_qualified: "2026-12-18" });
  });
  it("keeps a stock for at least three months after it last qualified, then only stops collecting it", () => {
    const kept = row("AAA", { retained: true, reasons: ["popular"], first_qualified: "2026-09-01", last_qualified: "2026-09-19" });
    expect(updateRetention([kept], new Map(), "2026-12-18").retained).toEqual(["AAA"]);
    const later = updateRetention([kept], new Map(), "2026-12-19");
    expect(later.retained).toEqual([]); expect(later.expired).toEqual(["AAA"]);
    expect(updateRetention([kept], new Map([["AAA", ["popular" as ScreenGroup]]]), "2026-12-19").retained).toEqual(["AAA"]);
  });
  it("admits every scored qualifier beyond the former cap, including previously unretained names", () => {
    const existing = Array.from({ length: 1525 }, (_, i) => row(`A${i}`, { retained: true, last_qualified: "2026-12-17" }));
    existing.push(row("ZZZ"));
    const qualified = new Map<string, ScreenGroup[]>([["ZZZ", ["long-term"]], ["DKNG", ["sports"]]]);
    const result = updateRetention(existing, qualified, "2026-12-18");
    expect(result.retained).toHaveLength(1527);
    expect(result.added).toEqual(["DKNG", "ZZZ"]);
    expect(result.changed.find((r) => r.ticker === "ZZZ")).toMatchObject({ retained: true, reasons: ["long-term"], first_qualified: "2026-12-18" });
  });
  it("lets unchanged thresholds determine the count even when estimated storage exceeds the warning", () => {
    const qualified = new Map<string, ScreenGroup[]>();
    for (let i = 0; i < 2200; i++) qualified.set(`Q${i}`, screenReasons(base, flat));
    qualified.set("FAIL", screenReasons(emptyBaseline(), flat));
    const result = updateRetention([], qualified, "2026-12-18");
    expect(result.retained).toHaveLength(2200);
    expect(result.retained).not.toContain("FAIL");
    expect(estimateDetailBytes(result.retained.length)).toBeGreaterThan(RETENTION_RULES.warnBytes);
    expect(result.added).toHaveLength(2200);
  });
  it("builds the day so far from completed bars and estimates three months of storage", () => {
    const bars = [{ ticker: "A", bar_time: "2026-12-18T14:45:00.000Z", open: 11, high: 13, low: 10.5, close: 12, volume: 20 }, { ticker: "A", bar_time: "2026-12-18T14:30:00.000Z", open: 10, high: 11, low: 9, close: 11, volume: 10 }];
    expect(dayStates(bars).get("A")).toEqual({ open: 10, high: 13, low: 9, price: 12, volume: 30 });
    expect(estimateDetailBytes(1414)).toBe(231_613_200);
    expect(RETENTION_RULES.warnBytes).toBe(350_000_000);
  });
  it("needs real history for a baseline and never fills absent sessions", () => {
    const n = 70, c = Float64Array.from({ length: n }, (_, i) => 10 + i * 0.1), v = new Float64Array(n).fill(1000);
    const b = baselineAt({ o: c, h: c, l: c, c, v }, n - 1, 3);
    expect(b).toMatchObject({ prevClose: c[n - 1], avgVolume20: 1000, high63: c[n - 1], close63: c[n - 64], marketRet63: 3 });
    const thin = new Float64Array(n).fill(NaN); thin[n - 1] = 5;
    expect(baselineAt({ o: thin, h: thin, l: thin, c: thin, v: thin }, n - 1, 3)).toMatchObject({ prevClose: 5, avgVolume20: null, high63: null, sma50: null });
  });
});
