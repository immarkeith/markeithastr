import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { PriceFeed } from "./alpaca.js";
import { availableIntervals, collectDelayed, encodeBars, localSipFiles, readDay, readSession, readSummary, reconcileSession, researchDecision, sessionIntervals } from "./sip-market.js";
import type { IntradayBar, IntradayTimeframe } from "./types.js";

let dir: string;
beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), "astr-sip-")); });
afterEach(async () => { await rm(dir, { recursive: true, force: true }); });
// Winter: 9:30 AM Eastern is 14:30 UTC.
const session = { date: "2026-12-28", open: "09:30", close: "16:00" }, at = (hhmm: string) => new Date(`2026-12-28T${hhmm}:00Z`);
const provider = (price = () => 10) => {
  const calls: Array<{ feed: PriceFeed | undefined; start: string; end: string }> = [];
  return { calls, getIntradayBars: async (tickers: string[], _t: IntradayTimeframe, start: string, end: string, _bad?: (t: string) => void, feed?: PriceFeed) => {
    calls.push({ feed, start, end });
    if (tickers.includes("BAD")) throw new Error("Alpaca request failed (400): invalid symbol: BAD");
    const out: IntradayBar[] = [];
    for (const ticker of tickers) for (const t of sessionIntervals(session)) if (t >= Date.parse(start) && t <= Date.parse(end)) out.push({ ticker, bar_time: new Date(t).toISOString(), open: price(), high: price(), low: price(), close: price(), volume: 5 });
    return out;
  } };
};

describe("delayed SIP", () => {
  it("asks only for intervals that finished at least sixteen minutes ago: at 10:02 none for 9:45, at 9:47 none at all", () => {
    expect(availableIntervals(session, at("14:47"))).toEqual([]);
    expect(availableIntervals(session, at("15:02")).map((t) => new Date(t).toISOString())).toEqual(["2026-12-28T14:30:00.000Z"]);
    expect(availableIntervals(session, at("15:17"))).toHaveLength(2);
    expect(sessionIntervals(session)).toHaveLength(26);
    expect(sessionIntervals({ ...session, close: "13:00" })).toHaveLength(14);
  });
  it("saves each interval once, makes up a missed run, and never asks the live feed", async () => {
    const files = localSipFiles(dir), client = provider(), run = (time: string) => collectDelayed({ client, files, session, symbols: ["AAA", "BAD", "BBB"], now: at(time) });
    const first = await run("15:02");
    expect(first).toMatchObject({ saved: [{ interval: "2026-12-28T14:30:00.000Z", bars: 2 }], refused: ["BAD"] });
    // The 10:17 run never started; 10:32 collects both intervals.
    expect((await run("15:32")).saved).toHaveLength(2);
    expect(await run("15:33")).toMatchObject({ saved: [], alreadySaved: 3 });
    expect(client.calls.every((c) => c.feed === "sip")).toBe(true);
  });
  it("replaces the day's delayed files with one verified full session and reports what changed", async () => {
    const files = localSipFiles(dir);
    await collectDelayed({ client: provider(), files, session, symbols: ["AAA"], now: at("15:02") });
    await expect(reconcileSession({ client: provider(), files, session, symbols: ["AAA"], now: at("21:10") })).rejects.toThrow("not fully available");
    const summary = await reconcileSession({ client: provider(() => 11), files, session, symbols: ["AAA", "BBB"], now: at("21:30") });
    expect(summary).toMatchObject({ rows: 52, stocks: 2, intervals: 26, delayed: { intervals: 1, bars: 1, changed: 1, addedLater: 1, withdrawn: 0 } });
    expect((await files.list("sip/2026-12-28")).map((f) => f.name).sort()).toEqual(["final.csv.gz", "summary.json"]);
    expect(await readSession(files, "2026-12-28")).toHaveLength(52);
  });
  it("does not mark a session complete when any interval is absent for the whole market", async () => {
    const files = localSipFiles(dir), full = provider();
    const client = { getIntradayBars: async (...a: Parameters<typeof full.getIntradayBars>) => (await full.getIntradayBars(...a)).filter((b) => b.bar_time !== "2026-12-28T16:00:00.000Z") };
    await expect(reconcileSession({ client, files, session, symbols: ["AAA"], now: at("21:30") })).rejects.toThrow("1 of 26 intervals");
    expect(await readSummary(files, "2026-12-28")).toBeNull();
  });
});

describe("the day the researchers read", () => {
  const market = (from: number, stocks: number) => sessionIntervals(session).flatMap((t) => Array.from({ length: stocks }, (_, i): IntradayBar => ({ ticker: `T${from + i}`, bar_time: new Date(t).toISOString(), open: 1, high: 1, low: 1, close: 1, volume: 1 })));
  it("loads a full reconciled market day (over 200,000 bars), the size that stopped the December 29 update", async () => {
    const files = localSipFiles(dir), bars = market(0, 8500), { data, csvSha256 } = encodeBars(bars);
    await files.write(`sip/${session.date}/final.csv.gz`, data);
    await files.write(`sip/${session.date}/summary.json`, Buffer.from(JSON.stringify({ session: session.date, rows: bars.length, csvSha256 })));
    expect(await readDay(files, session.date)).toHaveLength(221_000);
  });
  it("loads one very large catch-up interval file", async () => {
    const files = localSipFiles(dir), bars = market(0, 8500);
    await files.write(`sip/${session.date}/part-1430.csv.gz`, encodeBars(bars).data);
    expect(await readDay(files, session.date)).toHaveLength(bars.length);
  });
});
describe("after-close research", () => {
  it("runs for a new finished session and says plainly when the day was already reviewed", () => {
    expect(researchDecision("2026-12-29", "2026-12-28").run).toBe(true);
    const repeat = researchDecision("2026-12-29", "2026-12-29");
    expect(repeat.run).toBe(false);
    expect(repeat.reason).toContain("Already done: all seven departments were reviewed through 2026-12-29");
    expect(researchDecision(null, "").run).toBe(false);
  });
});
