import { describe, expect, it } from "vitest";
import { buildMarket, type BarRow } from "../market";
import type { ResearchTrade } from "../curve";
import { holdingHurdle, type Outcome } from "./rules";
import { gradeFormula, peerCheck, profitCheck, summarize } from "./grading";
import { reliabilityByStock } from "./reliability";
import { preserveCoverage } from "./coverage";
import { regimeByDate } from "./regime";
import { earlierExitStudy } from "./exits";
import { delayedPurchases, neverPurchased, stillWaiting, type Decision } from "./audits";
import { REVIEW_WINDOWS, floorsFromFile, floorsToFile, followThrough, learnFloors, minimumFloor, reviewDiscoveries, scanDiscoveries, startingFloor, type Discovery } from "./discovery";
import { missedOpportunities } from "./missed";
import { evidenceFor, likelyRange } from "./evidence";
import { forecastAccuracy } from "./forecast";
import { curveReturn, emptyLedger, forwardOutcomes, mergeForward, type ForwardTrade } from "./forward";
import { siteStandings } from "./standings";
import { RESEARCHERS } from "../registry";
import { BYOB_V1 } from "../byob/byob";
import { CE_V1 } from "../consumer-entertainment/ce";
import { sportsDecisions } from "../../sports-research/continuous/decisions";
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
  it("measures a formula from its first finished trade; thirty trades only makes the grade preliminary", () => {
    const early = profitCheck(summarize(record("AAA", 1, 5, "2024-01-02", -0.03)));
    expect(early).toMatchObject({ pass: false, stage: "early", failures: ["not_enough_trades", "net_return_not_positive", "profit_factor_not_above_one"] });
    expect(early.hurdle).toBeCloseTo(holdingHurdle(1));
    expect(profitCheck(summarize(record("AAA", 30, 40)))).toMatchObject({ pass: true, stage: "preliminary" });
    expect(profitCheck(summarize([])).stage).toBe("no_trades");
  });
  it("keeps win rate, profitability and predictive accuracy as three separate measures", () => {
    // Mostly winners, yet it loses money: a high win rate is neither profit nor accuracy.
    const s = summarize(record("AAA", 36, 40, "2024-01-02", -0.30));
    expect(s.winRate).toBe(0.9);
    expect(s.averageNet!).toBeLessThan(0);
    expect(s.averageWin).toBeCloseTo(0.02);
    expect(s.winRange!.low).toBeLessThan(0.9);
    expect(s.winRange!.high).toBeGreaterThan(0.9);
    const input = { id: "v1", department: "d", frozenOn: "2023-12-31", outcomes: record("AAA", 36, 40, "2023-06-01", -0.30), curveReturn: -0.5 };
    const site = siteStandings({ versions: [input], reports: { d: departmentReport([input], []) }, savedThrough: "2023-12-31", reviewedThrough: null });
    const shown = site.departments[0]!.versions[0]!;
    expect(shown).toMatchObject({ winRatePct: 90, averageWinPct: 2, averageLossPct: -30, predictiveAccuracy: null, verdict: "fails_profit_check", status: "active" });
    expect(shown.averageTradePct).toBeCloseTo(-1.2);
    expect(Object.keys(shown).some((k) => /accuracy|reliab/i.test(k) && k !== "predictiveAccuracy")).toBe(false);
  });
  it("gives a small sample a wide likely range and a large one a narrow range", () => {
    const five = likelyRange(5, 5)!, many = likelyRange(98, 100)!;
    expect(five.low).toBeCloseTo(0.566, 2);
    expect(five.high).toBe(1);
    expect(many.low).toBeGreaterThan(0.92);
    expect(many.high - many.low).toBeLessThan(five.high - five.low);
    expect(likelyRange(0, 0)).toBeNull();
    expect([0, 4, 5, 29, 30].map((n) => evidenceFor(n))).toEqual(["collecting", "collecting", "preliminary", "preliminary", "stronger"]);
  });
  it("never lets a top peer rank stand in for profit, nor examined history stand in for unseen results", () => {
    const losing = Array.from({ length: 40 }, (_, i) => trade("AAA", i % 2 ? 0.01 : -0.02));
    expect(peerCheck(-1, [-5, -6, -7, -8, -9]).pass).toBe(true);
    expect(gradeFormula({ history: losing, unseen: [], peerEdges: [-50, -60, -70] }).verdict).toBe("fails_profit_check");
    const winning = Array.from({ length: 40 }, (_, i) => trade("AAA", i % 2 ? 0.02 : -0.01));
    expect(gradeFormula({ history: winning, unseen: [], peerEdges: [1000, 2000, 3000] }).verdict).toBe("profitable_not_top_of_peers");
    expect(gradeFormula({ history: winning, unseen: [], peerEdges: [1, 2, 3] }).verdict).toBe("passes_history_awaiting_unseen");
    expect(gradeFormula({ history: winning, unseen: winning, peerEdges: [1, 2, 3] }).verdict).toBe("passes_on_unseen_provisional");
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
    expect(nike.kept[0]).toMatchObject({ winRate: 0.98, evidence: "stronger" });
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
  it("never lets five unseen results, however good, take a stock from another version", () => {
    const five = preserveCoverage([v1, { id: "v3", cells: wide(record("NKE", 5, 5, seen)) }]);
    const nike = five.cells.find((c) => c.cell === "NKE")!;
    expect(nike.kept.map((k) => [k.version, k.evidence])).toEqual([["v3", "preliminary"], ["v1", "stronger"]]);
    expect(nike.kept[0]!.range.low).toBeLessThan(0.6);
    expect(five.versions.find((v) => v.id === "v1")!.status).toBe("active");
    // Twenty-nine is still short of the stronger-evidence milestone; thirty reaches it.
    expect(preserveCoverage([v1, { id: "v3", cells: wide(record("NKE", 29, 29, seen)) }]).versions.find((v) => v.id === "v1")!.status).toBe("active");
    expect(preserveCoverage([v1, { id: "v3", cells: wide(record("NKE", 30, 30, seen)) }]).versions.find((v) => v.id === "v1")!.status).toBe("can_be_archived");
  });
  it("retires nothing unless coverage expands, and nothing merely for losing money", () => {
    // A twin that matches Nike exactly but reaches no other stock adds no coverage, so neither version may be archived.
    const twin = preserveCoverage([v1, { id: "v3", cells: reliabilityByStock(record("NKE", 98, 100, seen), frozen) }]);
    expect(twin.versions.map((v) => [v.id, v.status, v.note])).toEqual([["v1", "active", "keeps_stocks"], ["v3", "active", "matched_without_added_coverage"]]);
    const losing = preserveCoverage([v1, { id: "bad", cells: reliabilityByStock(record("DKNG", 10, 100, seen, -0.05), frozen) }]);
    expect(losing.versions.find((v) => v.id === "bad")).toMatchObject({ status: "active", note: "no_profitable_stock_yet", kept: 0 });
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
      q("STREAK", 5), q("STREAK", 6), q("STREAK", 7), q("STREAK", 8),
      { ticker: "NOPE", date: sessions[2]!, qualified: false, bought: false, reason: "score_below_threshold" },
    ];
    expect(delayedPurchases(decisions, sessions)).toEqual([{ ticker: "SLOW", firstQualified: sessions[0], bought: sessions[24], waitSessions: 24, formal: false, qualifications: 7, heldBackBy: { held_back: 6 } }]);
    // Three separate occasions count; four qualifying days in one streak are a single occasion.
    expect(neverPurchased(decisions, sessions)).toEqual([{ ticker: "NEVER", events: 3, qualifications: 3, first: sessions[1], last: sessions[30], spanSessions: 29, formal: false, heldBackBy: { held_back: 3 } }]);
    // One month (21 sessions) is the starting wait; a 20-session wait is not yet audited.
    expect(delayedPurchases([q("WAIT", 0), q("WAIT", 5), q("WAIT", 10), q("WAIT", 15), q("WAIT", 20, true)], sessions)).toEqual([]);
    expect(delayedPurchases([q("WAIT", 0), q("WAIT", 5), q("WAIT", 10), q("WAIT", 15), q("WAIT", 19), q("WAIT", 21, true)], sessions).map((d) => d.waitSessions)).toEqual([21]);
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
    expect(review.recommendations).toMatchObject({ profitable: 1, stillOpen: 0 });
    expect(review.missed.missed.map((m) => [m.ticker, m.reason])).toEqual([["MISS", "score_below_threshold"]]);
    expect(review.ideas.map((i) => i.kind)).toEqual(["earlier_exit", "filter_cost_opportunities"]);
  });

  it("reads saved trade histories through their column names", () => {
    const rows = outcomesFrom({ columns: ["status", "net_return_pct", "ticker", "sessions_held", "exit_date", "buy_date"], rows: [["closed", "1.5", "NKE", 3, "2024-01-05", "2024-01-02"], ["unresolved", null, "X", 1, null, "2024-01-02"]] });
    expect(rows).toEqual([{ ticker: "NKE", entryDate: "2024-01-02", exitDate: "2024-01-05", sessions: 3, netReturn: 0.015, status: "closed" }]);
    expect(() => outcomesFrom({ columns: ["ticker"], rows: [] })).toThrow(/missing its buy_date column/);
  });

  it("scores predictive accuracy against each forecast's own stated target, apart from any trade result", () => {
    const days = Array.from({ length: 8 }, (_, i) => `2024-01-${String(i + 2).padStart(2, "0")}`);
    const flat = (ticker: string, closes: number[]): BarRow[] => closes.map((c, i) => ({ ticker, bar_date: days[i]!, open: c, high: c, low: c, close: c, volume: 1 }));
    const market = buildMarket([...flat("SPY", Array(8).fill(100) as number[]), ...flat("MISS", [10, 10, 12, 12, 12, 12, 12, 12])], "SPY", days.at(-1)!);
    const up = (ticker: string, date: string, move: number) => ({ ticker, date, direction: "up" as const, move, sessions: 3 });
    const accuracy = forecastAccuracy([up("MISS", days[0]!, 0.15), up("MISS", days[0]!, 0.5), up("SPY", days[6]!, 0.01), up("GONE", days[0]!, 0.1)], market);
    expect(accuracy).toMatchObject({ stated: 4, scored: 2, correct: 1, rate: 0.5, pending: 1, unverifiable: 1, evidence: "collecting" });
    expect(accuracy.averageRealisedMove).toBeCloseTo(0.2);
    // Direction, target and size of the miss are separate: both forecasts had the direction right, one reached its target.
    expect(accuracy).toMatchObject({ directionCorrect: 2, directionRate: 1, traded: 0 });
    expect(accuracy.averageErrorPp).toBeCloseTo(17.5);
    expect(accuracy.averageSignedErrorPp).toBeCloseTo(-12.5);
    expect(forecastAccuracy([up("MISS", days[0]!, 0.15)], market, undefined, () => -0.01)).toMatchObject({ correct: 1, traded: 1, profitableTrades: 0 });
    expect(forecastAccuracy([{ ticker: "MISS", date: days[0]!, direction: "down", move: 0.1, sessions: 3 }], market)).toMatchObject({ scored: 1, correct: 0 });
  });

  it("adds forward paper results once and never rewrites a saved one", () => {
    const t = (ticker: string, entryDate: string, exitDate: string | null, netReturn: number): ForwardTrade => ({ ticker, signalDate: entryDate, entryDate, exitDate, sessions: 2, netReturn, exitReason: "r",
      status: exitDate ? "closed" : "open", marks: [[exitDate ?? entryDate, 100 * (1 + netReturn), 100 * (1 + netReturn)]] });
    const first = mergeForward(emptyLedger("k", "2024-01-31"), [t("OLD", "2024-01-10", "2024-01-12", 0.5), t("NKE", "2024-02-01", "2024-02-05", 0.01), t("DKNG", "2024-02-05", null, 0.03)], "2024-02-05");
    expect(first).toMatchObject({ added: 1, disagreements: 0 });
    expect(first.ledger.rows).toEqual([["NKE", "", "2024-02-01", "2024-02-01", "2024-02-05", 2, "1.000000", "r", "2024-02-05"]]);
    expect(forwardOutcomes(first.ledger).map((o) => [o.ticker, o.status])).toEqual([["NKE", "closed"], ["DKNG", "open"]]);
    const again = mergeForward(first.ledger, [t("NKE", "2024-02-01", "2024-02-05", 0.09), t("DKNG", "2024-02-05", "2024-02-06", 0.02)], "2024-02-06");
    expect(again).toMatchObject({ added: 1, disagreements: 1, notReproduced: 0 });
    expect(again.ledger.rows[0]![6]).toBe("1.000000");
    expect(again.ledger.open).toEqual([]);
    expect(() => mergeForward(again.ledger, [], "2024-02-01")).toThrow(/already saved through/);
    expect(curveReturn([t("A", "2024-02-01", "2024-02-02", 0.1), t("B", "2024-02-01", "2024-02-02", -0.1)])).toBeCloseTo(0);
    // Unseen results are counted separately from examined history when a version is graded.
    const cells = reliabilityByStock(forwardOutcomes(again.ledger), "2024-01-31");
    expect(cells.get("NKE")!.unseen.n).toBe(1);
    expect(cells.get("NKE")!.history.n).toBe(0);
  });

  it("records every decision in all six registry departments without changing a single result", () => {
    let seed = 7;
    const rand = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    const days: string[] = [];
    for (const d = new Date("2023-01-02T00:00:00Z"); days.length < 320; d.setUTCDate(d.getUTCDate() + 1)) if (d.getUTCDay() % 6 !== 0) days.push(d.toISOString().slice(0, 10));
    const names = ["SPY", ...BYOB_V1.universe!.slice(0, 5), ...CE_V1.universe!.slice(0, 5), ...Array.from({ length: 12 }, (_, i) => `T${i}`)];
    const rows: BarRow[] = [];
    for (const ticker of new Set(names)) {
      let price = 20 + rand() * 80, trend = 0.002;
      for (const [i, bar_date] of days.entries()) {
        if (i % 40 === 0) trend = (rand() - 0.4) * 0.012;
        const open = price * (1 + (rand() - 0.5) * 0.05), close = open * (1 + trend + (rand() - 0.5) * 0.05);
        rows.push({ ticker, bar_date, open, high: Math.max(open, close) * (1 + rand() * 0.01), low: Math.min(open, close) * (1 - rand() * 0.01), close, volume: Math.round(300_000 + rand() * 3_000_000) });
        price = close;
      }
    }
    const market = buildMarket(rows, "SPY", days.at(-1)!);
    let trades = 0;
    const departments = new Set<string>();
    for (const [id, def] of Object.entries(RESEARCHERS)) {
      const decisions: Decision[] = [];
      const plain = def.run(market), observed = def.run(market, (d) => decisions.push(d));
      expect(observed.trades, id).toEqual(plain.trades);
      expect(observed.metrics, id).toEqual(plain.metrics);
      expect(decisions.length, id).toBeGreaterThan(0);
      const bought = new Set(decisions.filter((d) => d.bought).map((d) => `${d.ticker}|${d.date}`));
      expect(bought.size, id).toBe(observed.trades.length);
      expect(observed.trades.every((t) => bought.has(`${t.ticker}|${t.signalDate}`)), id).toBe(true);
      expect(decisions.every((d) => !d.bought || d.qualified), id).toBe(true);
      // Both audits accept what was recorded.
      delayedPurchases(decisions, market.sessions); neverPurchased(decisions, market.sessions);
      trades += observed.trades.length; departments.add(id.replace(/-v\d+$/, ""));
    }
    expect(departments.size).toBe(6);
    expect(trades).toBeGreaterThan(0);
  });

  it("reads the Sports department's saved evaluations as decisions, so it gets the same two audits", () => {
    const evaluation = (ticker: string, signal_date: string, decision: string, setup = "volatility_breakout") => ({ category: "evaluations" as const, key: `${setup}:${ticker}:${signal_date}`, payload: { ticker, signal_date, decision, setup } });
    const decisions = sportsDecisions([
      evaluation("NKE", "2024-03-01", "gate2_below_top_quintile"), evaluation("NKE", "2024-03-01", "qualified", "pullback_in_trend"),
      evaluation("DKNG", "2024-03-01", "qualified_already_holding_same_setup"), evaluation("LULU", "2024-03-01", "observing_insufficient_matured_setup_history"),
      { category: "scores", key: "x", payload: { ticker: "NKE", signal_date: "2024-03-01", decision: "qualified" } },
    ]);
    expect(decisions).toEqual([
      { ticker: "NKE", date: "2024-03-01", qualified: true, bought: true, reason: "bought" },
      { ticker: "DKNG", date: "2024-03-01", qualified: true, bought: false, reason: "qualified_already_holding_same_setup" },
      { ticker: "LULU", date: "2024-03-01", qualified: false, bought: false, reason: "observing_insufficient_matured_setup_history" },
    ]);
  });
  const dates = (n: number) => Array.from({ length: n }, (_, i) => new Date(Date.UTC(2024, 0, 1 + i)).toISOString().slice(0, 10));
  const closes = (days: string[], ticker: string, values: number[], opens: number[] = values): BarRow[] => days.map((d, i) => ({ ticker, bar_date: d, open: opens[i]!, high: values[i]!, low: values[i]!, close: values[i]!, volume: 1 }));
  const pad = (values: number[], n: number) => [...values, ...Array<number>(n - values.length).fill(values.at(-1)!)];
  const shortTerm = REVIEW_WINDOWS["short-term-spike"]!;

  it("marks a two-month wait as a formal audit beside the one-month one, and sees stocks still waiting", () => {
    const sessions = dates(60);
    const q = (ticker: string, i: number, bought = false): Decision => ({ ticker, date: sessions[i]!, qualified: true, bought, reason: bought ? "bought" : "held_back" });
    const every5 = (ticker: string, last: number) => Array.from({ length: last / 5 + 1 }, (_, k) => q(ticker, k * 5));
    const decisions = [...every5("MONTH", 20), q("MONTH", 25, true), ...every5("TWO", 40), q("TWO", 45, true), ...every5("STILL", 45), q("OLD", 0), q("OLD", 5)];
    expect(delayedPurchases(decisions, sessions).map((d) => [d.ticker, d.waitSessions, d.formal])).toEqual([["TWO", 45, true], ["MONTH", 25, false]]);
    // Still qualifying at session 48 without a purchase: raised now rather than only once it is finally bought. A run that went quiet is not.
    expect(stillWaiting(decisions, sessions, sessions[48]!)).toMatchObject([{ ticker: "STILL", waitSessions: 48, formal: true, qualifications: 10 }]);
    expect(stillWaiting(decisions, sessions, sessions[30]!).map((d) => [d.ticker, d.formal])).toEqual([["STILL", false], ["TWO", false]]);
  });

  it("finds a 5% gain in one day, consecutive smaller gains and the reference move for Short-Term, each once", () => {
    const days = dates(30), rising = Array.from({ length: 14 }, (_, i) => 100 * 1.005 ** i);
    const market = buildMarket([
      ...closes(days, "SPY", pad([100], 30)),
      ...closes(days, "ONE", pad([100, 100, 100, 100, 100, 100, 105.5], 30)),
      ...closes(days, "STEPS", pad([100, 100, 102, 104, 106.2], 30)),
      ...closes(days, "BIG", pad([100, 100, 112], 30)),
      ...closes(days, "RUN", pad(rising, 30)),
      ...closes(days, "TINY", pad([100, 100, 102.5], 30)),
      ...closes(days, "SPLIT", pad([10, 10, 100], 30)),
    ], "SPY", days.at(-1)!);
    expect(startingFloor(shortTerm)).toBeCloseTo(0.05);
    const found: Discovery[] = [];
    scanDiscoveries(market, shortTerm, (d) => found.push(d));
    const by = (t: string) => found.filter((d) => d.ticker === t);
    expect(found.map((d) => d.ticker).sort()).toEqual(["BIG", "ONE", "RUN", "STEPS"]);
    expect(by("ONE")[0]).toMatchObject({ date: days[6], sessions: 1, tier: "smaller", faster: true, accumulated: false });
    // Three rises of about 2% each: no single day reaches 5%, their total does.
    expect(by("STEPS")[0]).toMatchObject({ date: days[4], startDate: days[1], sessions: 3, tier: "smaller", faster: true, risingSessions: 3, accumulated: true });
    expect(by("BIG")[0]).toMatchObject({ tier: "reference", sessions: 1 });
    // Ten rises of 0.5%: longer than the five-session reference time, still found through the unbroken run.
    expect(by("RUN")[0]).toMatchObject({ date: days[10], sessions: 10, faster: false, accumulated: true });
    // A stock that has earned a lower floor of its own is found at 2.5%; the floor can never be raised above the starting one.
    const own: Discovery[] = [];
    scanDiscoveries(market, shortTerm, (d) => own.push(d), { floors: new Map([["TINY", { floor: 0.02, windows: 40, byMood: {} }], ["ONE", { floor: 0.5, windows: 40, byMood: {} }]]) });
    expect(own.find((d) => d.ticker === "TINY")).toMatchObject({ ownFloor: true, floor: 0.02 });
    expect(own.find((d) => d.ticker === "ONE")).toMatchObject({ ownFloor: false });
    // Asking about one day gives the same answer as asking about the whole history.
    const later: Discovery[] = [];
    scanDiscoveries(market, shortTerm, (d) => later.push(d), { fromIndex: 6 });
    expect(later).toEqual(found.filter((d) => d.date >= days[6]!));
    // One version's view: it held STEPS, missed the rest, and the reason recorded at each move's start is attached.
    const review = reviewDiscoveries(found, [{ ticker: "STEPS", entryDate: days[2]!, exitDate: days[5]!, sessions: 3, netReturn: 0.03, status: "closed" }], { reasonAt: (t) => (t === "ONE" ? "score_below_threshold" : undefined) });
    expect(review).toMatchObject({ found: 4, reference: 1, smaller: 3, inOneSession: 2, consecutiveSmallerGains: 2, caught: 1, turnedAwayBy: { score_below_threshold: 1, not_looked_at_or_no_decision_recorded: 2 } });
    expect(reviewDiscoveries(found, [], { universe: new Set(["ONE"]) }).found).toBe(1);
  });

  it("learns each stock's own floor from past behaviour only, never above the starting floor nor below a profitable move", () => {
    const days = dates(121), saw = (peak: number) => Array.from({ length: 121 }, (_, i) => (i % 5 === 1 ? peak : 100));
    const market = buildMarket([...closes(days, "SPY", pad([100], 121)), ...closes(days, "QUIET", saw(102)), ...closes(days, "WILD", saw(120))], "SPY", days.at(-1)!);
    const floors = learnFloors(market, shortTerm);
    expect(floors.get("QUIET")).toMatchObject({ windows: 24 });
    expect(floors.get("QUIET")!.floor).toBeCloseTo(0.02);
    expect(floors.has("WILD")).toBe(false);
    expect(floors.get("SPY")!.floor).toBeCloseTo(minimumFloor(5));
    // Too few finished windows by an earlier date: the stock keeps the department's starting floor.
    expect(learnFloors(market, shortTerm, { through: days[60]! }).size).toBe(0);
    expect(floorsFromFile(floorsToFile("short-term-spike", shortTerm, days.at(-1)!, floors)).get("QUIET")).toMatchObject({ floor: 0.02, windows: 24 });
    // What followed: QUIET's 2% moves were found on its own floor and had all faded within the holding time.
    const after = followThrough(market, shortTerm);
    scanDiscoveries(market, shortTerm, (d, i) => after.add(d, i), { floors });
    const group = after.report()["smaller_on_own_floor"]!;
    expect(group.finished).toBeGreaterThan(5);
    expect(group).toMatchObject({ stillUpShare: 0 });
    expect(group.averageWorst).toBeLessThan(0);
  });

  it("lets a version with a lower win rate take a stock only when it is clearly better taken together", () => {
    const mix = (wins: number, gain: number, loss: number) => Array.from({ length: 100 }, (_, i) => trade("NKE", i < wins ? gain : loss, seen));
    const holder = { id: "v1", cells: reliabilityByStock(mix(60, 0.02, -0.01), frozen) };
    const nike = (challenger: Outcome[]) => preserveCoverage([holder, { id: "v2", cells: reliabilityByStock(challenger, frozen) }]).cells.find((c) => c.cell === "NKE")!;
    // 45% winners but four times the size: far more profit, same losses.
    const better = nike(mix(45, 0.08, -0.01));
    expect(better.kept.map((k) => k.version)).toEqual(["v2"]);
    expect(better.released[0]).toMatchObject({ version: "v1", coveredBy: "v2", how: "joint_comparison" });
    // Same average result with a lower win rate is a close call: both stay.
    expect(nike(mix(45, 0.03, -0.01)).kept.map((k) => k.version).sort()).toEqual(["v1", "v2"]);
    // More profit bought with clearly larger losses is not accepted.
    expect(nike(mix(45, 0.08, -0.015)).kept.map((k) => k.version).sort()).toEqual(["v1", "v2"]);
    // And never on a handful of results.
    expect(nike(mix(45, 0.08, -0.01).slice(40, 60)).kept.map((k) => k.version).sort()).toEqual(["v1", "v2"]);
  });
});
