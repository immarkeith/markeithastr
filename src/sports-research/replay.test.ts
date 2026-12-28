import { describe, expect, it } from "vitest";
import { addUtcDays } from "../market-data/calendar";
import type { DailyBar } from "../market-data/types";
import type { ReplayCandidate, ReplayConfig, ReplayEvent } from "./backtest-types";
import { runReplay } from "./replay";
import { runPairedSportsReplay, type DiscoveryEvidence } from "./paired-replay";

interface Fixture {
  config: ReplayConfig;
  bars: DailyBar[];
  entryDates: string[];
}

function weekdays(start: string, count: number): string[] {
  const output: string[] = [];
  for (let date = start; output.length < count; date = addUtcDays(date, 1)) {
    const day = new Date(`${date}T00:00:00Z`).getUTCDay();
    if (day !== 0 && day !== 6) output.push(date);
  }
  return output;
}

function flatBar(ticker: string, bar_date: string): DailyBar {
  return { ticker, bar_date, open: 100, high: 101, low: 99, close: 100, volume: 200 };
}

function fixture(tickers = ["AAA"], startingCash = "100000"): Fixture {
  const dates = weekdays("2020-12-01", 120);
  const entryIndexes = [30, 50, 70, 90];
  const entryDates = entryIndexes.map((index) => dates[index] as string);
  const events: ReplayEvent[] = entryDates.map((date, index) => ({
    key: `event-${index}`, name: ` Championship ${index}`, league: "NBA", stage: "championship",
    occurredDate: addUtcDays(date, -1), announcedDate: null, availabilityStatus: "schedule_availability_unverified_missing",
  }));
  const candidates: ReplayCandidate[] = [];
  for (const ticker of tickers) {
    for (let index = 0; index < events.length; index++) {
      const event = events[index] as ReplayEvent;
      candidates.push({
        key: `candidate-${ticker}-${index}`, eventKey: event.key, ticker, role: "broadcaster",
        relationshipKey: "reviewed-test-relationship", relationshipAnnouncedDate: "2020-01-01",
        exposureValidFrom: "2020-01-01", exposureValidTo: null, parentEvidenceStatus: "verified", exposureEvidenceStatus: "verified", peers: ["PEER"],
      });
    }
  }
  const bars: DailyBar[] = [];
  for (const ticker of ["SPY", "PEER", ...tickers]) {
    for (const date of dates) bars.push(flatBar(ticker, date));
  }
  for (const ticker of tickers) {
    for (const entryIndex of entryIndexes) {
      const exitDate = dates[entryIndex + 3] as string;
      const bar = bars.find((item) => item.ticker === ticker && item.bar_date === exitDate);
      if (!bar) throw new Error("Fixture exit missing");
      Object.assign(bar, { open: 110, high: 111, low: 109, close: 110 });
    }
  }
  return {
    config: {
      key: "test-replay-v1", methodologyVersion: "test-open-to-open-v1", startDate: "2021-01-01",
      endDate: dates.at(-1) as string, startingCash, marketTicker: "SPY", atrSessions: 2,
      atrStopMultiple: 2, baselineWindows: 2, matchedWindows: 1, events, candidates,
    },
    bars, entryDates,
  };
}

function payload(result: ReturnType<typeof runReplay>, key: string) {
  const record = result.records.find((item) => item.key === key);
  if (!record) throw new Error(`Record not found: ${key}`);
  return record.payload;
}

describe("point-in-time sports replay", () => {
  it("matches a hand-reconciled 10% open-to-open result after three matured reactions", () => {
    const { config, bars } = fixture();
    const result = runReplay(config, bars);
    expect(result.counts).toMatchObject({ candidates: 4, signals: 1, executed: 1, capitalConstrained: 0, unresolvedStudies: 0 });
    expect(payload(result, "test-replay-v1:evaluation:candidate-AAA-0")["reason"]).toBe("insufficient history (0/3)");
    expect(payload(result, "test-replay-v1:evaluation:candidate-AAA-3")).toMatchObject({ confidence: "0.750000", execution_status: "executed" });
    expect(payload(result, "test-replay-v1:holding:candidate-AAA-3")).toMatchObject({ quantity: "1000.000000", cost: "100000.000000" });
    expect(payload(result, "test-replay-v1:exit:candidate-AAA-3")).toMatchObject({ exit_price: "110.000000", realized_pnl: "10000.000000", exit_reason: "research_horizon_open" });
    expect(payload(result, "test-replay-v1:run")).toMatchObject({ final_equity: "110000.000000", final_pnl: "10000.000000" });
    expect(runReplay(config, bars)).toEqual(result);
  });

  it("selects every qualifier and splits available cash equally", () => {
    const { config, bars } = fixture(["AAA", "BBB"]);
    const result = runReplay(config, bars);
    expect(result.counts).toMatchObject({ signals: 2, executed: 2 });
    expect(payload(result, "test-replay-v1:holding:candidate-AAA-3")).toMatchObject({ quantity: "500.000000", cost: "50000.000000" });
    expect(payload(result, "test-replay-v1:holding:candidate-BBB-3")).toMatchObject({ quantity: "500.000000", cost: "50000.000000" });
    expect(payload(result, "test-replay-v1:run")["final_pnl"]).toBe("10000.000000");
    const exitDate = payload(result, "test-replay-v1:exit:candidate-AAA-3")["exit_date"] as string;
    expect(payload(result, `test-replay-v1:pnl:${exitDate}`)).toMatchObject({
      daily_pnl: "10000.000000",
      by_ticker: { AAA: "5000.000000", BBB: "5000.000000" },
      by_event: { "event-3": "10000.000000" },
    });
  });

  it("fills a gap-down ATR stop at the achievable open rather than the stop price", () => {
    const { config, bars, entryDates } = fixture();
    const entryIndex = config.marketTicker ? weekdays("2020-12-01", 120).indexOf(entryDates[3] as string) : -1;
    const gapDate = weekdays("2020-12-01", 120)[entryIndex + 1] as string;
    const bar = bars.find((item) => item.ticker === "AAA" && item.bar_date === gapDate);
    if (!bar) throw new Error("Gap fixture missing");
    Object.assign(bar, { open: 90, high: 91, low: 89, close: 90 });
    const result = runReplay(config, bars);
    expect(payload(result, "test-replay-v1:exit:candidate-AAA-3")).toMatchObject({ exit_price: "90.000000", exit_reason: "atr_gap_down_open", realized_pnl: "-10000.000000" });
    expect(payload(result, "test-replay-v1:run")["final_equity"]).toBe("90000.000000");
  });

  it("logs a qualified candidate that cannot be funded instead of inventing cash", () => {
    const { config, bars } = fixture(["AAA"], "0.000001");
    const result = runReplay(config, bars);
    expect(result.counts).toMatchObject({ signals: 1, executed: 0, capitalConstrained: 1 });
    expect(payload(result, "test-replay-v1:evaluation:candidate-AAA-3")["execution_status"]).toBe("qualified_unexecuted_capital_constraint");
    expect(payload(result, "test-replay-v1:run")["final_equity"]).toBe("0.000001");
  });

  it("blocks future relationships and tags missing peer controls explicitly", () => {
    const future = fixture();
    const candidate = future.config.candidates[3] as ReplayCandidate;
    candidate.relationshipAnnouncedDate = addUtcDays((future.config.events[3] as ReplayEvent).occurredDate, 1);
    const blocked = runReplay(future.config, future.bars);
    expect(blocked.counts.executed).toBe(0);
    expect(blocked.records.filter((record) => record.category === "pnl")).toHaveLength(0);
    expect(payload(blocked, "test-replay-v1:evaluation:candidate-AAA-3")["eligibility"]).toBe("relationship_not_yet_announced");

    const missing = fixture();
    const firstExitIndex = weekdays("2020-12-01", 120).indexOf(missing.entryDates[0] as string) + 3;
    const firstExitDate = weekdays("2020-12-01", 120)[firstExitIndex] as string;
    missing.bars = missing.bars.filter((bar) => !(bar.ticker === "PEER" && bar.bar_date === firstExitDate));
    const unresolved = runReplay(missing.config, missing.bars);
    const study = payload(unresolved, "test-replay-v1:study:candidate-AAA-0");
    expect(study).toMatchObject({ status: "unresolved", attribution: "association_only_not_causation" });
    expect(study["missing"]).toContain("peer_bars:PEER");
    expect(unresolved.counts.executed).toBe(0);
  });

  it("does not let future price changes alter the decision made at entry", () => {
    const original = fixture();
    const changed = fixture();
    const dates = weekdays("2020-12-01", 120);
    const entryIndex = dates.indexOf(changed.entryDates[3] as string);
    for (const bar of changed.bars) {
      if (bar.ticker === "AAA" && dates.indexOf(bar.bar_date) > entryIndex) bar.close = 1000;
    }
    const before = payload(runReplay(original.config, original.bars), "test-replay-v1:evaluation:candidate-AAA-3");
    const after = payload(runReplay(changed.config, changed.bars), "test-replay-v1:evaluation:candidate-AAA-3");
    expect(after["confidence"]).toBe(before["confidence"]);
    expect(after["components"]).toEqual(before["components"]);
  });
});

describe("paired blind discovery replay", () => {
  it("keeps missed actionable evidence and later information out of original scores", () => {
    const { config, bars } = fixture();
    const evidence: DiscoveryEvidence[] = config.candidates.map(candidate => {
      const event = config.events.find(item => item.key === candidate.eventKey)!;
      return { candidate, eventPublicDate: event.occurredDate, relationshipPublicDate: "2020-01-01", discoveredDate: event.occurredDate };
    });
    const missed = evidence[3]!;
    missed.discoveredDate = addUtcDays(missed.eventPublicDate!, 1);
    const result = runPairedSportsReplay(config, evidence, bars);
    expect(result.original.counts).toMatchObject({ candidates: 3, executed: 0 });
    expect(result.hindsight.counterfactual.counts).toMatchObject({ candidates: 4, executed: 1 });
    expect(result.hindsight.misses).toEqual([{ candidateKey: missed.candidate.key, eventKey: missed.candidate.eventKey, ticker: missed.candidate.ticker, classification: "available_but_not_discovered", actionable: true }]);
    expect(result.hindsight.predictiveAccuracyEligible).toBe(false);
    const changed = evidence.map(row => row === missed ? { ...row, relationshipPublicDate: addUtcDays(row.eventPublicDate!, 1) } : row);
    const later = runPairedSportsReplay(config, changed, bars);
    expect(later.original).toEqual(result.original);
    expect(later.hindsight.counterfactual.counts.executed).toBe(0);
    expect(later.hindsight.misses[0]?.actionable).toBe(false);
  });
  it("does not learn from unverified relationships or backdated discovery", () => {
    const { config, bars } = fixture();
    const evidence: DiscoveryEvidence[] = config.candidates.map(candidate => {
      const event = config.events.find(item => item.key === candidate.eventKey)!;
      return { candidate, eventPublicDate: event.occurredDate, relationshipPublicDate: "2020-01-01", discoveredDate: event.occurredDate };
    });
    evidence[0]!.candidate.parentEvidenceStatus = "unverified_missing";
    evidence[1]!.discoveredDate = "2020-01-01";
    const result = runPairedSportsReplay(config, evidence, bars);
    expect(result.original.counts.candidates).toBe(2);
    expect(result.hindsight.counterfactual.counts.candidates).toBe(3);
    expect(result.original.counts.executed).toBe(0);
  });
});
