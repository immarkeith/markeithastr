import { describe, expect, it } from "vitest";
import type { AlpacaMarketDataClient } from "./alpaca.js";
import { runCatchUp } from "./catch-up.js";
import type { MarketDataStore, RunStatus } from "./store.js";
import {
  barKey,
  type Baseline,
  type DailyBar,
  type GapRecord,
  type RunSummary,
} from "./types.js";

class FakeStore implements MarketDataStore {
  readonly bars = new Map<string, DailyBar>();
  readonly gaps: GapRecord[] = [];
  finishStatus: RunStatus | undefined;
  finishSummary: RunSummary | undefined;

  async getBaseline(): Promise<Baseline> {
    return {
      row_count: 100 + this.bars.size,
      ticker_count: 2,
      first_date: "2020-07-27",
      last_date: this.bars.size > 0 ? "2026-11-27" : "2026-11-25",
    };
  }

  async getTickerRanges() {
    return [
      { ticker: "AAPL", first_date: "2020-07-27", last_date: "2026-11-25" },
      { ticker: "DIS", first_date: "2020-07-27", last_date: "2026-11-25" },
    ];
  }

  async getExistingBarKeys(): Promise<Set<string>> {
    return new Set();
  }

  async upsertBars(bars: DailyBar[]): Promise<void> {
    for (const bar of bars) this.bars.set(barKey(bar.ticker, bar.bar_date), bar);
  }

  async upsertGaps(gaps: GapRecord[]): Promise<void> {
    this.gaps.push(...gaps);
  }

  async createRun(): Promise<string> {
    return "run-1";
  }

  async finishRun(_id: string, status: RunStatus, summary: RunSummary): Promise<void> {
    this.finishStatus = status;
    this.finishSummary = summary;
  }

  async failRun(): Promise<void> {
    throw new Error("Unexpected failed run");
  }
}

const calendar = [{ date: "2026-11-27", open: "09:30", close: "13:00" }];
const now = new Date("2026-11-30T22:00:00Z");

function clientWithBars(getDailyBars: (tickers: string[]) => Promise<DailyBar[]>): AlpacaMarketDataClient {
  return {
    getCalendar: async () => calendar,
    getDailyBars,
  } as unknown as AlpacaMarketDataClient;
}

describe("catch-up integration", () => {
  it("stores a real bar and records a confirmed empty response without inventing data", async () => {
    const store = new FakeStore();
    const result = await runCatchUp(clientWithBars(async () => [{
      ticker: "AAPL",
      bar_date: "2026-11-27",
      open: 100,
      high: 104,
      low: 99,
      close: 103,
      volume: 500000,
    }]), store, { now });

    expect(result.newBars).toBe(1);
    expect(result.after.row_count).toBe(101);
    expect(result.verifiedNoBar).toBe(1);
    expect(result.unresolvedGaps).toBe(0);
    expect(store.bars.get(barKey("AAPL", "2026-11-27"))?.close).toBe(103);
    expect(store.bars.has(barKey("DIS", "2026-11-27"))).toBe(false);
    expect(store.gaps.find((gap) => gap.ticker === "DIS")?.status).toBe("verified_no_bar");
    expect(store.finishStatus).toBe("completed");
  });

  it("backfills an explicitly added universe ticker without duplicating known coverage", async () => {
    const store = new FakeStore();
    const result = await runCatchUp(clientWithBars(async (tickers) => tickers.includes("NKE") ? [{
      ticker: "NKE", bar_date: "2026-11-27", open: 50, high: 52, low: 49, close: 51, volume: 900,
    }] : []), store, { now, start: "2026-11-27", end: "2026-11-27", additionalTickers: ["NKE"], onlyAdditionalTickers: true });
    expect(result.newBars).toBe(1);
    expect(store.bars.get(barKey("NKE", "2026-11-27"))?.close).toBe(51);
    expect(result.details?.["additionalTickers"]).toEqual(["NKE"]);
    expect(result.unresolvedGaps).toBe(0);
  });

  it("leaves failed downloads explicitly unresolved for a safe retry", async () => {
    const store = new FakeStore();
    const result = await runCatchUp(clientWithBars(async () => {
      throw new Error("provider unavailable");
    }), store, { now });

    expect(result.newBars).toBe(0);
    expect(result.unresolvedGaps).toBe(2);
    expect(result.errorCount).toBe(1);
    expect(store.gaps.every((gap) => gap.status === "error")).toBe(true);
    expect(store.finishStatus).toBe("completed_with_gaps");
  });
});

describe("archive-backed startup", () => {
  it("starts from verified archive history when the price table is empty", async () => {
    const store = new FakeStore();
    store.getBaseline = async () => ({ row_count: store.bars.size, ticker_count: 0, first_date: null, last_date: store.bars.size ? "2026-11-27" : null });
    const result = await runCatchUp(clientWithBars(async () => [{ ticker: "AAPL", bar_date: "2026-11-27", open: 100, high: 104, low: 99, close: 103, volume: 500000 }]), store, { now, archiveLastDate: "2026-11-25" });
    expect(result.requestedStart).toBe("2026-11-26");
    expect(result.newBars).toBe(1);
  });
  it("does not count a failed database save as recovered data", async () => {
    const store = new FakeStore();
    store.upsertBars = async () => { throw new Error("storage budget reached"); };
    const result = await runCatchUp(clientWithBars(async () => [{ ticker: "AAPL", bar_date: "2026-11-27", open: 100, high: 104, low: 99, close: 103, volume: 500000 }]), store, { now });
    expect(result.barsWritten).toBe(0);
    expect(result.newBars).toBe(0);
    expect(result.unresolvedGaps).toBe(2);
  });
});

describe("owner approval hold", () => {
  const sessions = ["2026-12-09", "2026-12-10", "2026-12-11", "2026-12-14", "2026-12-15"].map((date) => ({ date, open: "09:30", close: "16:00" }));
  const holds = [{ start: "2026-12-09", end: "2026-12-14", reason: "awaiting approval" }];
  const bar = (bar_date: string): DailyBar => ({ ticker: "AAPL", bar_date, open: 100, high: 104, low: 99, close: 103, volume: 500000 });
  const client = (upTo: string) => ({
    getCalendar: async () => sessions.filter((s) => s.date <= upTo),
    getDailyBars: async () => sessions.filter((s) => s.date <= upTo).map((s) => bar(s.date)),
  }) as unknown as AlpacaMarketDataClient;
  const emptyStore = () => {
    const store = new FakeStore();
    store.getBaseline = async () => ({ row_count: store.bars.size, ticker_count: 0, first_date: null, last_date: [...store.bars.values()].map((b) => b.bar_date).sort().at(-1) ?? null });
    store.getTickerRanges = async () => [{ ticker: "AAPL", first_date: "2020-07-27", last_date: "2026-12-08" }];
    return store;
  };

  it("pulls nothing while every completed session is still awaiting approval", async () => {
    const store = emptyStore();
    const result = await runCatchUp(client("2026-12-14"), store, { now: new Date("2026-12-15T04:00:00Z"), archiveLastDate: "2026-12-08", approvalHolds: holds, mode: "daily" });
    expect(result.newBars).toBe(0);
    expect(store.bars.size).toBe(0);
    expect(store.gaps).toEqual([]);
    expect(result.details?.["heldSessions"]).toEqual(["2026-12-09", "2026-12-10", "2026-12-11", "2026-12-14"]);
  });

  it("starts with the first session after the hold and leaves December 9-14 untouched", async () => {
    const store = emptyStore();
    const result = await runCatchUp(client("2026-12-15"), store, { now: new Date("2026-12-15T22:00:00Z"), archiveLastDate: "2026-12-08", approvalHolds: holds, mode: "daily" });
    expect([...store.bars.values()].map((b) => b.bar_date)).toEqual(["2026-12-15"]);
    expect(result.newBars).toBe(1);
    expect(store.gaps.some((gap) => gap.bar_date < "2026-12-15")).toBe(false);
  });

  it("pulls the held sessions only when the owner's approved range is requested explicitly", async () => {
    const store = emptyStore();
    const result = await runCatchUp(client("2026-12-15"), store, { now: new Date("2026-12-15T22:00:00Z"), archiveLastDate: "2026-12-08", approvalHolds: holds, start: "2026-12-09", end: "2026-12-14" });
    expect([...store.bars.values()].map((b) => b.bar_date).sort()).toEqual(["2026-12-09", "2026-12-10", "2026-12-11", "2026-12-14"]);
    expect(result.newBars).toBe(4);
  });
});
