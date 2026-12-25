import { describe, expect, it } from "vitest";
import { buildMarket, type BarRow } from "../market";
import type { ResearchTrade } from "../curve";
import { holdingHurdle, type Outcome } from "./rules";
import { gradeFormula, peerCheck, profitCheck, summarize } from "./grading";
import { reliabilityByStock } from "./reliability";
import { preserveCoverage } from "./coverage";
import { regimeByDate } from "./regime";
import { earlierExitStudy } from "./exits";
import { delayedPurchases, neverPurchased, type Decision } from "./audits";
import { missedOpportunities } from "./missed";
import { departmentReport } from "./department";
import { dailyReview } from "./review";
import { outcomesFrom } from "../../../scripts/researcher-review";

const trade = (ticker: string, netReturn: number, entryDate = "2024-01-02", sessions = 1): Outcome => ({ ticker, entryDate, exitDate: entryDate, sessions, netReturn, status: "closed" });
/** `right` winners of +2% and the rest losers of -1%, all in one stock. */
const record = (ticker: string, right: number, total: number, entryDate = "2024-01-02", loss = -0.01): Outcome[] =>
  Array.from({ length: total }, (_, i) => trade(ticker, i < right ? 0.02 : loss, entryDate));

describe("universal researcher rules", () => {
  it("scales the minimum return to the holding period: 0.25% clears one day but not three months", () => {
    expect(holdingHurdle(1)).toBeLessThan(holdingHurdle(63));
    const mix = (sessions: number) => summarize(Array.from({ length: 40 }, (_, i) => trade("AAA", i % 2 ? 0.0125 : -0.0075, "2024-01-02", sessions)));
    expect(mix(1).averageNet).toBeCloseTo(0.0025);
    expect(profitCheck(mix(1)).pass).toBe(true);
    expect(profitCheck(mix(63)).failures).toEqual(["below_holding_period_hurdle"]);
  });
  it("requires positive net return, profit factor above 1.0 and a P&L curve that made money", () => {
    const losing = summarize(Array.from({ length: 40 }, (_, i) => trade("AAA", i % 2 ? 0.01 : -0.02)));
    expect(profitCheck(losing).failures).toEqual(["net_return_not_positive", "profit_factor_not_above_one"]);
    const fine = summarize(Array.from({ length: 40 }, (_, i) => trade("AAA", i % 2 ? 0.02 : -0.01)));
    expect(profitCheck(fine, 0.2).pass).toBe(true);
    expect(profitCheck(fine, -0.1).failures).toEqual(["pl_curve_not_positive"]);
    expect(profitCheck(summarize(record("AAA", 5, 5))).failures).toEqual(["not_enough_trades"]);
  });
  it("never lets a top peer rank stand in for profit, nor examined history stand in for unseen results", () => {
    const losing = Array.from({ length: 40 }, (_, i) => trade("AAA", i % 2 ? 0.01 : -0.02));
    expect(peerCheck(-1, [-5, -6, -7, -8, -9]).pass).toBe(true);
    expect(gradeFormula({ history: losing, unseen: [], peerEdges: [-50, -60, -70] }).verdict).toBe("fails_profit_check");
    const winning = Array.from({ length: 40 }, (_, i) => trade("AAA", i % 2 ? 0.02 : -0.01));
    expect(gradeFormula({ history: winning, unseen: [], peerEdges: [1000, 2000, 3000] }).verdict).toBe("profitable_not_top_of_peers");
    expect(gradeFormula({ history: winning, unseen: [], peerEdges: [1, 2, 3] }).verdict).toBe("passes_history_awaiting_unseen");
    expect(gradeFormula({ history: winning, unseen: winning, peerEdges: [1, 2, 3] }).verdict).toBe("validated_on_unseen");
  });

  it("measures reliability from finished results, split into examined history and unseen", () => {
    const cells = reliabilityByStock([...record("NKE", 3, 4, "2024-01-02"), ...record("NKE", 1, 2, "2025-06-02"), { ...trade("NKE", 0.5), status: "open" }], "2024-12-31");
    expect(cells.get("NKE")!.history).toMatchObject({ n: 4, wins: 3, worstLoss: -0.01 });
    expect(cells.get("NKE")!.unseen).toMatchObject({ n: 2, wins: 1 });
  });
  it("labels market mood from benchmark levels through the prior session only", () => {
    const dates = Array.from({ length: 70 }, (_, i) => `d${String(i).padStart(2, "0")}`);
    const levels = dates.map((_, i) => (i < 65 ? 100 : 200));
    const moods = regimeByDate(dates, levels);
    expect(moods.get("d63")).toBeUndefined();
    expect(moods.get("d65")).toBe("sideways"); // the jump on d65 is not known until d66
    expect(moods.get("d66")).toBe("bull");
  });

  // The owner's example: V1 is right on Nike 98% of the time and nowhere else; V2 is right on 2,000 stocks but only 97% on Nike.
  const frozen = "2023-12-31", seen = "2024-06-03";
  const v1 = { id: "v1", cells: reliabilityByStock(record("NKE", 98, 100, seen), frozen) };
  const wide = (nike: Outcome[]) => reliabilityByStock([...nike, ...Array.from({ length: 2000 }, (_, i) => record(`S${i}`, 5, 5, seen)).flat()], frozen);
  it("keeps V1 active for Nike while it has the highest percentage there, however many other stocks V2 wins", () => {
    const result = preserveCoverage([v1, { id: "v2", cells: wide(record("NKE", 97, 100, seen)) }]);
    const nike = result.cells.find((c) => c.cell === "NKE")!;
    expect(nike.kept.map((k) => k.version)).toEqual(["v1"]);
    expect(nike.released.map((k) => k.version)).toEqual(["v2"]);
    expect(nike.kept[0]).toMatchObject({ rate: 0.98, validated: true });
    expect(result.versions.find((v) => v.id === "v1")).toMatchObject({ status: "active", kept: 1, leads: 1 });
    expect(result.versions.find((v) => v.id === "v2")).toMatchObject({ status: "active", leads: 2000 });
  });
  it("lets V1 leave only when a staying version matches Nike at 98% or better on unseen results with no worse risk", () => {
    const equal = preserveCoverage([v1, { id: "v3", cells: wide(record("NKE", 98, 100, seen)) }]);
    expect(equal.versions.find((v) => v.id === "v1")!.status).toBe("can_be_archived");
    expect(equal.cells.find((c) => c.cell === "NKE")!.released[0]).toMatchObject({ version: "v1", coveredBy: "v3" });
    const riskier = preserveCoverage([v1, { id: "v3", cells: wide(record("NKE", 99, 100, seen, -0.05)) }]);
    expect(riskier.versions.find((v) => v.id === "v1")!.status).toBe("active");
    // A better percentage that rests on examined history, or on too few unseen results, is uncertain: V1 stays.
    const examinedOnly = preserveCoverage([v1, { id: "v3", cells: wide(record("NKE", 100, 100, "2023-06-01")) }]);
    expect(examinedOnly.versions.find((v) => v.id === "v1")!.status).toBe("active");
    const tooFew = preserveCoverage([v1, { id: "v3", cells: wide(record("NKE", 4, 4, seen)) }]);
    expect(tooFew.versions.find((v) => v.id === "v1")!.status).toBe("active");
  });
  it("gives a department its top performer without removing the other version's stocks", () => {
    const report = departmentReport([
      { id: "v1", frozenOn: frozen, outcomes: record("NKE", 98, 100, seen), curveReturn: 0.1 },
      { id: "v2", frozenOn: frozen, outcomes: [...record("NKE", 97, 100, seen), ...record("DKNG", 30, 40, seen)], curveReturn: 0.4 },
    ], [0.5]);
    expect(report.top).toBe("v2");
    expect(report.versions.map((v) => v.coverage.status)).toEqual(["active", "active"]);
  });

  it("finds when selling sooner would have paid more, without touching the saved trade", () => {
    const path = (closes: number[], exit: number): ResearchTrade => ({
      ticker: "AAA", signalDate: "s", entryDate: "e", entryPrice: 100, initialStop: 90, checkpointDate: null, exitDate: "x", exitPrice: exit, exitReason: "r", status: "closed",
      extended: false, activationDate: null, sessions: closes.length + 1, grossReturn: exit / 100 - 1, netReturn: exit / 100 - 1, score: 99,
      marks: [...closes, exit].map((p, i) => [`d${i}`, p, p] as [string, number, number]),
    });
    const study = earlierExitStudy([path([104, 110, 103], 98), path([101, 106, 104], 102)]);
    expect(study.actualAverage).toBeCloseTo(0);
    expect(study.best).toMatchObject({ session: 2 });
    expect(study.best!.improvement).toBeCloseTo(0.08);
    expect(study.shareBetterEarlier).toBe(1);
    expect(earlierExitStudy([path([99, 98], 105)]).best).toBeNull();
  });

  it("audits stocks bought only after qualifying for a month or more, and stocks that qualified repeatedly but were never bought", () => {
    const sessions = Array.from({ length: 40 }, (_, i) => `2024-03-${String(i + 1).padStart(2, "0")}`);
    const q = (ticker: string, i: number, bought = false): Decision => ({ ticker, date: sessions[i]!, qualified: true, bought, reason: bought ? "bought" : "held_back" });
    const decisions = [
      ...[0, 4, 8, 12, 16, 20].map((i) => q("SLOW", i)), q("SLOW", 24, true),
      q("FAST", 3), q("FAST", 4, true),
      q("GAP", 0), q("GAP", 30, true),
      q("NEVER", 1), q("NEVER", 9), q("NEVER", 30),
      { ticker: "NOPE", date: sessions[2]!, qualified: false, bought: false, reason: "score_below_threshold" },
    ];
    expect(delayedPurchases(decisions, sessions)).toEqual([{ ticker: "SLOW", firstQualified: sessions[0], bought: sessions[24], waitSessions: 24, qualifications: 7, heldBackBy: { held_back: 6 } }]);
    expect(neverPurchased(decisions)).toEqual([{ ticker: "NEVER", qualifications: 3, first: sessions[1], last: sessions[30], heldBackBy: { held_back: 3 } }]);
  });

  it("counts a missed move once, credits a held one, and sets aside jumps that look like stock splits", () => {
    const days = Array.from({ length: 8 }, (_, i) => `2024-01-${String(i + 2).padStart(2, "0")}`);
    const bars = (ticker: string, closes: number[], opens: number[] = closes): BarRow[] => closes.map((c, i) => ({ ticker, bar_date: days[i]!, open: opens[i]!, high: c, low: c, close: c, volume: 1 }));
    const market = buildMarket([
      ...bars("SPY", [100, 100, 100, 100, 100, 100, 100, 100]),
      ...bars("MISS", [10, 10, 12, 12, 12, 12, 12, 12]),
      ...bars("HELD", [10, 10, 12, 12, 12, 12, 12, 12]),
      ...bars("SPLIT", [10, 10, 100, 100, 100, 100, 100, 100], [10, 10, 100, 100, 100, 100, 100, 100]),
    ], "SPY", days.at(-1)!);
    const report = missedOpportunities(market, [{ ticker: "HELD", entryDate: days[1]!, exitDate: days[3]!, sessions: 2, netReturn: 0.2, status: "closed" }], 3, 0.15, { reasonAt: () => "score_below_threshold" });
    expect(report).toMatchObject({ opportunities: 2, captured: 1 });
    expect(report.missed).toEqual([{ ticker: "MISS", startDate: days[0], peakDate: days[2], gain: 0.2, captured: false, reason: "score_below_threshold" }].map((m) => ({ ...m, gain: expect.closeTo(0.2) })));
    expect(report.unverifiable).toBeGreaterThan(0);
  });

  it("reviews one trading day from what was known by its close", () => {
    const days = Array.from({ length: 8 }, (_, i) => `2024-01-${String(i + 2).padStart(2, "0")}`);
    const flat = (ticker: string, closes: number[]): BarRow[] => closes.map((c, i) => ({ ticker, bar_date: days[i]!, open: c, high: c, low: c, close: c, volume: 1 }));
    const market = buildMarket([...flat("SPY", Array(8).fill(100) as number[]), ...flat("MISS", [10, 10, 12, 12, 12, 12, 12, 12])], "SPY", days.at(-1)!);
    const done: ResearchTrade = { ticker: "SPY", signalDate: days[0]!, entryDate: days[1]!, entryPrice: 100, initialStop: 90, checkpointDate: null, exitDate: days[3]!, exitPrice: 101, exitReason: "r", status: "closed",
      extended: false, activationDate: null, sessions: 3, grossReturn: 0.01, netReturn: 0.01, score: 1, marks: [[days[1]!, 100, 100], [days[2]!, 104, 104], [days[3]!, 101, 101]] };
    const later: ResearchTrade = { ...done, ticker: "MISS", entryDate: days[6]!, exitDate: days[7]!, signalDate: days[5]! };
    const review = dailyReview({ date: days[3]!, trades: [done, later], market, horizonSessions: 3, targetGain: 0.15,
      decisions: [{ ticker: "MISS", date: days[0]!, qualified: false, bought: false, reason: "score_below_threshold" }] });
    expect(review.recommendations).toMatchObject({ cameTrue: 1, stillOpen: 0 });
    expect(review.missed.missed.map((m) => [m.ticker, m.reason])).toEqual([["MISS", "score_below_threshold"]]);
    expect(review.ideas.map((i) => i.kind)).toEqual(["earlier_exit", "filter_cost_opportunities"]);
  });

  it("reads saved trade histories through their column names", () => {
    const rows = outcomesFrom({ columns: ["status", "net_return_pct", "ticker", "sessions_held", "exit_date", "buy_date"], rows: [["closed", "1.5", "NKE", 3, "2024-01-05", "2024-01-02"], ["unresolved", null, "X", 1, null, "2024-01-02"]] });
    expect(rows).toEqual([{ ticker: "NKE", entryDate: "2024-01-02", exitDate: "2024-01-05", sessions: 3, netReturn: 0.015, status: "closed" }]);
    expect(() => outcomesFrom({ columns: ["ticker"], rows: [] })).toThrow(/missing its buy_date column/);
  });
});
