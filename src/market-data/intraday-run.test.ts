import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  collect: vi.fn(), readAll: vi.fn(), upsert: vi.fn(), recordQualifications: vi.fn(), writeAndVerify: vi.fn(), from: vi.fn(), rpc: vi.fn(),
}));
vi.mock("./intraday.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./intraday.js")>();
  return { ...actual, collectIntraday: state.collect };
});
vi.mock("./intraday-universe-store.js", () => ({
  IntradayUniverseStore: class {
    readAll = state.readAll;
    upsert = state.upsert;
    recordQualifications = state.recordQualifications;
  },
}));
vi.mock("./intraday-store.js", () => ({
  UniversalIntradayStore: class { writeAndVerify = state.writeAndVerify; },
}));
vi.mock("../integrations/supabase/client.server.js", () => ({ supabaseAdmin: { from: state.from, rpc: state.rpc } }));
vi.mock("./collection-status.js", () => ({ canPublishIntradayStatus: () => false, recordCollection: vi.fn() }));

import { runIntraday } from "./intraday-run.js";
import type { AlpacaMarketDataClient } from "./alpaca.js";

const bar = { ticker: "ASTR", bar_time: "2026-12-31T14:45:00.000Z", open: 10, high: 11, low: 9, close: 10.5, volume: 1000 };
const query = {
  select: () => query, gte: () => query, lte: () => query, order: () => query,
  range: async () => ({ data: [], error: null }),
};

beforeEach(() => {
  vi.clearAllMocks();
  state.from.mockReturnValue(query);
  state.rpc.mockResolvedValue({ data: { database_bytes: 100_000_000, bars_15m_bytes: 0, bars_5m_bytes: 0, bars_1h_bytes: 0 }, error: null });
  state.readAll.mockResolvedValue([]);
  state.upsert.mockResolvedValue(undefined);
  state.recordQualifications.mockRejectedValue(new Error("database refused"));
  state.writeAndVerify.mockResolvedValue(1);
  state.collect.mockResolvedValue({
    mode: "completed_interval_collection", bars: [bar], tickers: ["ASTR"], asOf: "2026-12-30", holdingsWarning: null,
    qualified: new Map([["ASTR", ["market"]]]), sessionClosed: false, sessionDate: "2026-12-31",
    sessionOpen: "2026-12-31T14:30:00.000Z", sessionClose: "2026-12-31T21:00:00.000Z",
  });
});

describe("live qualification saving", () => {
  it("turns the run red when qualification saving fails, after still saving the bars", async () => {
    const outcome = await runIntraday({
      now: new Date("2026-12-31T15:05:00.000Z"), client: {} as AlpacaMarketDataClient, write: true,
      automatic: { market: ["ASTR"] },
    });
    expect(outcome.status).toBe("failed");
    expect(outcome.failure).toContain("Live qualification save failed");
    expect(state.writeAndVerify).toHaveBeenCalledWith([bar], "15Min");
  });
});
