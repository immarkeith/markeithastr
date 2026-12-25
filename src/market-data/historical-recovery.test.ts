import { copyFile, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { BAR_HEADER } from "./bar-csv.js";
import { parseRecoveryQueue, recoverDaily, sortedBarCursor } from "./daily-recovery.js";
import { backfillIntraday, HISTORY_PREFIX, type BackfillOptions } from "./intraday-backfill.js";
import type { ArchiveRecord } from "./intraday-archive.js";
import { barKey, type DailyBar, type IntradayBar, type MarketSession } from "./types.js";

let dir: string;
beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), "astr-recovery-")); });
afterEach(async () => { await rm(dir, { recursive: true, force: true }); });
const bar = (ticker: string, bar_date: string, close = 10): DailyBar => ({ ticker, bar_date, open: close, high: close + 1, low: close - 1, close, volume: 100 });

describe("daily recovery", () => {
  it("reads the owner's list by its date column and drops repeats", () => {
    expect(parseRecoveryQueue("date,stored_stocks,reason\n2021-10-25,1239,gaps\n2020-01-02,0,none\n2021-10-25,1239,gaps\n")).toEqual(["2020-01-02", "2021-10-25"]);
    expect(() => parseRecoveryQueue("day\n2021-10-25\n")).toThrow("date");
    expect(() => parseRecoveryQueue("date\nyesterday\n")).toThrow();
  });
  it("hands out a sorted archive batch by batch", async () => {
    const path = join(dir, "seed.csv");
    await writeFile(path, `${BAR_HEADER}\nAAA,2021-10-25,10,11,9,10,100\nBBB,2021-10-25,10,11,9,10,100\nCCC,2021-10-25,10,11,9,10,100\n`);
    const cursor = sortedBarCursor(path), seen: string[][] = [[], []];
    await cursor.through("BBB", (b) => seen[0]!.push(b.ticker));
    await cursor.through("ZZZ", (b) => seen[1]!.push(b.ticker));
    await expect(cursor.through("AAA", () => {})).rejects.toThrow("ticker order");
    cursor.close();
    expect(seen).toEqual([["AAA", "BBB"], ["CCC"]]);
  });
  const provider = [bar("AAA", "2021-10-25"), bar("AAA", "2021-10-26"), bar("BBB", "2021-10-25", 20), bar("CCC", "2021-10-25"), { ...bar("DDD", "2021-10-25"), low: 50 }];
  const setup = (write: boolean) => {
    const held = new Map([[barKey("AAA", "2021-10-25"), bar("AAA", "2021-10-25")], [barKey("BBB", "2021-10-25"), bar("BBB", "2021-10-25", 19)]]), saved: DailyBar[] = [];
    return { saved, options: { client: { getDailyBars: async (t: string[]) => provider.filter((b) => t.includes(b.ticker)) }, dates: ["2021-10-25"], tickers: ["DDD", "CCC", "BBB", "AAA"], write,
      existing: async () => held, save: async (bars: DailyBar[]) => { saved.push(...bars); } } };
  };
  it("saves only bars ASTR does not hold and never overwrites a held bar", async () => {
    const { saved, options } = setup(true), report = await recoverDaily(options);
    expect(saved).toEqual([bar("CCC", "2021-10-25")]);
    expect(report).toMatchObject({ barsReturned: 4, alreadyHeld: 1, conflicts: 1, rejected: 1, missingFound: 1, saved: 1, datesRecovered: 1, stocksScanned: 4, stopped: null });
    expect(report.conflictSamples[0]).toContain("BBB 2021-10-25");
  });
  it("saves nothing in a dry run", async () => {
    const { saved, options } = setup(false), report = await recoverDaily(options);
    expect(saved).toEqual([]);
    expect(report).toMatchObject({ missingFound: 1, saved: 0 });
  });
  it("stops, keeping what was saved, when the database is out of room", async () => {
    const { options } = setup(true);
    const report = await recoverDaily({ ...options, batchSize: 1, save: async () => { throw new Error("Daily storage budget reached; no prices were deleted"); } });
    expect(report.saved).toBe(0);
    expect(report.stopped).toContain("storage budget");
  });
});

describe("fifteen-minute history recovery", () => {
  const sessions: MarketSession[] = [{ date: "2021-03-30", open: "09:30", close: "16:00" }, { date: "2021-03-31", open: "09:30", close: "16:00" }, { date: "2021-04-01", open: "09:30", close: "16:00" }];
  const at = (time: string, ticker = "SPY"): IntradayBar => ({ ticker, bar_time: time, open: 10, high: 11, low: 9, close: 10, volume: 5 });
  // 13:30 UTC is the 9:30 open in summer time; 12:00 UTC is before the open and 20:00 UTC is the close itself.
  const feed = [at("2021-03-30T13:30:00Z"), at("2021-03-30T13:30:00Z", "AAPL"), at("2021-03-30T12:00:00Z"), at("2021-03-30T20:00:00Z"), at("2021-03-31T13:45:00Z"), at("2021-04-01T13:30:00Z"),
    { ...at("2021-04-01T13:45:00Z"), low: 50 }];
  function world(overrides: Partial<BackfillOptions> = {}) {
    const files = new Map<string, string>(), records: ArchiveRecord[] = [], calls = { uploads: 0, fetches: 0 }, flags = { corrupt: false, free: 5e9 as number | null };
    let n = 0;
    const options: BackfillOptions = {
      client: { getCalendar: async () => sessions, getIntradayBars: async (tickers, _t, from, to) => { calls.fetches++; return feed.filter((b) => tickers.includes(b.ticker) && Date.parse(b.bar_time) >= Date.parse(from) && Date.parse(b.bar_time) <= Date.parse(to)); } },
      store: { archives: async () => records.map((r) => ({ ...r })), saveArchive: async (r) => { records.push(r); } },
      drive: { find: async (name) => files.has(name) ? name : null, freeBytes: async () => flags.free, download: async (id, to) => { await copyFile(files.get(id)!, to); },
        upload: async (name, path) => { calls.uploads++; const to = join(dir, `drive-${n++}`); await copyFile(path, to); if (flags.corrupt) await writeFile(to, "damaged"); files.set(name, to); return name; } },
      write: true, tickers: ["SPY", "AAPL"], start: "2021-03-01", end: "2021-04-30", now: new Date("2026-12-25T12:00:00Z"), workDir: join(dir, "work"), ...overrides };
    return { options, files, records, calls, flags };
  }
  it("writes one verified file per month, regular-session bars only, and records it as Drive-only", async () => {
    const w = world(), report = await backfillIntraday(w.options);
    expect(report.months.map((m) => [m.month, m.action, m.rows, m.stocks])).toEqual([["2021-03", "saved", 3, 2], ["2021-04", "saved", 1, 1]]);
    expect(report).toMatchObject({ remaining: 0, rejectedBars: 1, stopped: null });
    expect(w.records.map((r) => r.status)).toEqual(["pruned", "pruned"]);
    expect(w.records[0]!.id.startsWith(`${HISTORY_PREFIX}2021-03-2021-03-30_2021-03-31-`)).toBe(true);
    expect(w.records[0]!.sessions).toEqual({ "2021-03-30": 2, "2021-03-31": 1 });
  });
  it("continues where it stopped: finished months are neither fetched nor uploaded again", async () => {
    const w = world({ maxMonths: 1 }), first = await backfillIntraday(w.options);
    expect(first).toMatchObject({ remaining: 1, alreadyDone: 0 });
    const second = await backfillIntraday({ ...w.options, maxMonths: 5 });
    expect(second.months.map((m) => m.month)).toEqual(["2021-04"]);
    expect(second).toMatchObject({ alreadyDone: 1, remaining: 0 });
    expect(w.calls.uploads).toBe(2);
    const third = await backfillIntraday(w.options);
    expect(third.months).toEqual([]);
    expect(w.calls.uploads).toBe(2);
  });
  it("reuses an upload that was interrupted before it was recorded instead of adding a duplicate file", async () => {
    const w = world();
    await backfillIntraday(w.options);
    w.records.length = 0;
    const again = await backfillIntraday(w.options);
    expect(again.months.map((m) => m.action)).toEqual(["reused", "reused"]);
    expect(w.calls.uploads).toBe(2);
  });
  it("records nothing when the uploaded file does not read back exactly", async () => {
    const w = world(); w.flags.corrupt = true;
    const report = await backfillIntraday(w.options);
    expect(w.records).toEqual([]);
    expect(report.failed).toHaveLength(2);
    expect(report.stopped).toContain("Two months in a row failed");
  });
  it("uploads nothing when Google Drive is short of space, and nothing in a dry run", async () => {
    const low = world(); low.flags.free = 5e8;
    expect((await backfillIntraday(low.options)).stopped).toContain("500 MB free");
    expect(low.calls.uploads).toBe(0);
    const dry = world({ write: false }), report = await backfillIntraday(dry.options);
    expect(report.months.map((m) => m.action)).toEqual(["would-save", "would-save"]);
    expect(dry.calls.uploads).toBe(0);
    expect(dry.records).toEqual([]);
  });
  it("asks each month only for the stocks that traded then, and names sessions with no bar at all", async () => {
    const asked: string[][] = [];
    const w = world({ tickers: [], tickersFor: async (month) => month === "2021-03" ? ["SPY", "bad symbol"] : ["AAPL", "SPY"] });
    const fetch = w.options.client.getIntradayBars;
    w.options.client.getIntradayBars = async (tickers, ...rest) => { asked.push(tickers); return fetch(tickers, ...rest); };
    const report = await backfillIntraday(w.options);
    expect(asked).toEqual([["SPY"], ["AAPL", "SPY"]]);
    expect(report.months.map((m) => [m.month, m.rows, m.stocksRequested])).toEqual([["2021-03", 2, 1], ["2021-04", 1, 2]]);
    expect(report.months[0]!.missingSessions).toEqual(sessions.filter((s) => s.date.startsWith("2021-03") && !["2021-03-30", "2021-03-31"].includes(s.date)).map((s) => s.date));
  });
  it("keeps the same bars in the same file contents", async () => {
    const a = world(), b = world({ tickers: ["AAPL", "SPY", "SPY"] });
    await backfillIntraday(a.options); await backfillIntraday(b.options);
    expect(b.records.map((r) => r.csv_sha256)).toEqual(a.records.map((r) => r.csv_sha256));
    expect(await readFile(a.files.get(a.records[0]!.file_name)!)).toBeTruthy();
  });
});
