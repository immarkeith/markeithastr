import { describe, expect, it } from "vitest";
import { buildMarket, type BarRow } from "../market";
import { SPIKE_V1, runSpikeReplay, spikeIndicators, spikeScore, suspectedSplit } from "./spike";

// Weekday calendar starting Monday 2024-01-01 (synthetic sessions; real runs take sessions from SPY bars).
function dates(n: number): string[] {
  const out: string[] = [];
  const d = new Date("2024-01-01T00:00:00Z");
  while (out.length < n) { if (d.getUTCDay() % 6 !== 0) out.push(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() + 1); }
  return out;
}
const flat = (ticker: string, bar_date: string, price = 100, volume = 100_000): BarRow => ({ ticker, bar_date, open: price, high: price + 1, low: price - 1, close: price, volume });

/** 40 quiet sessions, a qualifying spike on session 40, then caller-supplied bars from the entry session (41) onwards. */
function scenario(after: Array<Partial<BarRow>>) {
  const ds = dates(41 + after.length);
  const rows: BarRow[] = ds.map((d) => flat("SPY", d));
  for (let i = 0; i < 40; i++) rows.push(flat("ABC", ds[i]!, 10 + (i % 2) * 0.1));
  rows.push({ ticker: "ABC", bar_date: ds[40]!, open: 10, high: 12.1, low: 10, close: 12, volume: 1_000_000 });
  after.forEach((bar, i) => rows.push({ ticker: "ABC", bar_date: ds[41 + i]!, open: 12, high: 12.2, low: 11.9, close: 12, volume: 100_000, ...bar }));
  return { ds, result: runSpikeReplay(buildMarket(rows, "SPY", ds.at(-1)!)) };
}

describe("Short-Term Spike V1", () => {
  it("applies the official weights and omits H instead of assuming it is neutral", () => {
    expect(spikeScore({ M: 100, V: 80, H: 50, B: 60, R: 40 })).toBeCloseTo(30 + 20 + 10 + 9 + 4);
    expect(spikeScore({ M: 100, V: 80, H: null, B: 60, R: 40 })).toBeCloseTo((30 + 20 + 9 + 4) / 0.8);
  });

  it("treats overnight moves on split factors as corporate actions, not gains or losses", () => {
    expect(suspectedSplit(10, 100)).toBe(true);
    expect(suspectedSplit(100, 50)).toBe(true);
    expect(suspectedSplit(100, 62)).toBe(false);
    expect(suspectedSplit(100, 108)).toBe(false);
  });

  it("does not let a later bar change an earlier indicator", () => {
    const ds = dates(60);
    const rows = ds.flatMap((d, i) => [flat("SPY", d), flat("ABC", d, 10 + i * 0.1)]);
    const changed = rows.map((r) => (r.ticker === "ABC" && r.bar_date === ds[59] ? { ...r, close: 999, high: 999 } : r));
    const a = spikeIndicators(buildMarket(rows, "SPY", ds[59]!).series[0]!), b = spikeIndicators(buildMarket(changed, "SPY", ds[59]!).series[0]!);
    expect(b.atr[50]).toBe(a.atr[50]); expect(b.mom[50]).toBe(a.mom[50]); expect(b.breakout[50]).toBe(a.breakout[50]);
  });

  it("buys at the next open and fills a gap-down stop at the open, not at the stop price", () => {
    const { ds, result } = scenario([{}, { open: 7, high: 7.2, low: 6.8, close: 7 }, {}]);
    const trade = result.trades[0]!;
    expect(trade.signalDate).toBe(ds[40]); expect(trade.entryDate).toBe(ds[41]); expect(trade.entryPrice).toBe(12);
    expect(trade.initialStop).toBeGreaterThan(7);
    expect(trade.exitReason).toBe("initial_stop_gap_open"); expect(trade.exitPrice).toBe(7);
    expect(trade.netReturn).toBeCloseTo((7 * 0.9995) / (12 * 1.0005) - 1, 10);
  });

  it("sells at the next open when the 3-calendar-day checkpoint finds no healthy profit", () => {
    // Entry is Tuesday 2024-02-27; first session on or after +3 calendar days is Friday 2024-03-01.
    const { ds, result } = scenario([{}, {}, {}, { close: 11.95 }, { open: 11.9 }, {}]);
    const trade = result.trades[0]!;
    expect(trade.entryDate).toBe("2024-02-27"); expect(trade.checkpointDate).toBe("2024-03-01");
    expect(trade.extended).toBe(false); expect(trade.exitReason).toBe("checkpoint_momentum_not_healthy");
    expect(trade.exitDate).toBe(ds[45]); expect(trade.exitPrice).toBe(11.9);
  });

  it("keeps a healthy trade past the checkpoint with a stop that tightens at once and never loosens", () => {
    const up = (p: number) => ({ open: p, high: p + 0.2, low: p - 0.1, close: p + 0.1 });
    const { result } = scenario([up(12), up(12.5), up(13), up(13.5), up(14), up(14.5), up(15), { open: 15, high: 15.1, low: 12.5, close: 12.6 }, {}]);
    const trade = result.trades[0]!;
    expect(trade.extended).toBe(true); expect(trade.activationDate).toBe("2024-03-01");
    expect(trade.exitReason).toBe("tightened_stop_touch");
    expect(trade.exitPrice!).toBeGreaterThan(Math.max(trade.initialStop, trade.entryPrice));
    expect(trade.netReturn).toBeGreaterThan(0);
    expect(trade.sessions).toBeGreaterThan(4);
  });

  it("keeps a trade with a missing held bar out of the curve and metrics", () => {
    const ds = dates(46);
    const rows: BarRow[] = ds.map((d) => flat("SPY", d));
    for (let i = 0; i < 40; i++) rows.push(flat("ABC", ds[i]!, 10 + (i % 2) * 0.1));
    rows.push({ ticker: "ABC", bar_date: ds[40]!, open: 10, high: 12.1, low: 10, close: 12, volume: 1_000_000 });
    rows.push({ ticker: "ABC", bar_date: ds[41]!, open: 12, high: 12.2, low: 11.9, close: 12, volume: 100_000 });
    const result = runSpikeReplay(buildMarket(rows, "SPY", ds[45]!), SPIKE_V1);
    expect(result.trades[0]!.status).toBe("unresolved");
    expect(result.metrics.unresolved_trades).toBe(1); expect(result.metrics.verified_trades).toBe(0); expect(result.points).toHaveLength(0);
  });
});
