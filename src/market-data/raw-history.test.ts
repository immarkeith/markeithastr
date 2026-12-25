import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { AlpacaAsset, PriceFeed } from "./alpaca.js";
import { extractCsv, type VerifiedArchive } from "./archive-client.js";
import { assertOneBasis, validateRegistry, type ArchiveSpec } from "./archive-registry.js";
import { UnifiedHistory } from "./history.js";
import { buildRawDaily, buildUniverse, inferSecurityType, localManifest, rawArchiveSpecs, readActivity, runRawHistory, UNIVERSE_ENTRY, type RawRunOptions } from "./raw-history.js";
import type { DailyBar } from "./types.js";

let dir: string;
beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), "astr-raw-")); });
afterEach(async () => { await rm(dir, { recursive: true, force: true }); });
const bar = (ticker: string, bar_date: string, close = 10): DailyBar => ({ ticker, bar_date, open: close, high: close + 1, low: close - 1, close, volume: 100 });
const asset = (symbol: string, status = "active", name = `${symbol} Inc. Common Stock`): AlpacaAsset => ({ id: `id-${symbol}-${status}`, symbol, name, exchange: "NYSE", status, tradable: status === "active" });
const legacy: ArchiveSpec = { priceBasis: "mixed_legacy", id: "legacy", driveFileId: "abc", zipSha256: "a".repeat(64), csvSha256: "b".repeat(64), csvName: "bars.csv", rowCount: 1, tickerCount: 1, firstDate: "2021-03-01", lastDate: "2021-03-01" };

describe("price basis", () => {
  it("requires every registered archive to state its basis", () => {
    const { priceBasis: _basis, ...unlabelled } = legacy;
    expect(() => validateRegistry([unlabelled])).toThrow("price basis");
    expect(validateRegistry([legacy])[0]?.priceBasis).toBe("mixed_legacy");
  });
  it("refuses to combine raw prices with the adjusted original, or two different feeds", () => {
    const raw = (feed: PriceFeed): ArchiveSpec => ({ ...legacy, priceBasis: "raw", feed, id: `raw-${feed}` });
    expect(() => assertOneBasis([legacy, raw("iex")])).toThrow("Incompatible price histories");
    expect(() => assertOneBasis([raw("iex"), raw("sip")])).toThrow("Incompatible price histories");
    expect(assertOneBasis([raw("iex"), { ...raw("iex"), id: "raw-iex-2" }])).toBe("raw");
    const archive = (spec: ArchiveSpec): VerifiedArchive => ({ spec, csvPath: "x", ranges: [], source: "verified_cache" });
    expect(() => new UnifiedHistory([archive(legacy), archive(raw("iex"))])).toThrow("Incompatible price histories");
    // Working-database bars continue the original file only; they are never appended to a raw history.
    expect(() => new UnifiedHistory([archive(raw("iex"))], { eachBar: async () => {} })).toThrow("raw-price history");
  });
});

describe("raw daily history", () => {
  const provider = [bar("AAA", "2021-03-02"), bar("AAA", "2021-03-01"), bar("BBB", "2021-03-01", 20), bar("AAA", "2021-04-01"), bar("AAA", "2021-03-06"), { ...bar("CCC", "2021-03-01"), low: 50 }];
  const client = (calls: Array<{ batch: string[]; feed: PriceFeed | undefined }> = []) => ({
    getDailyBars: async (batch: string[], _s: string, _e: string, _bad?: (t: string) => void, feed?: PriceFeed) => {
      calls.push({ batch, feed });
      if (batch.includes("BAD")) throw new Error("Alpaca request failed (400): invalid symbol: BAD");
      return provider.filter((b) => batch.includes(b.ticker));
    },
    getCorporateActions: async (start: string) => start.startsWith("2021") ? [{ type: "forward_splits", record: { id: "s1", symbol: "AAA", ex_date: "2021-03-02", new_rate: 4, old_rate: 1 } },
      { type: "name_changes", record: { id: "n1", old_symbol: "OLD", new_symbol: "AAA", process_date: "2021-02-01" } }] : [],
  });
  const sessions = ["2021-03-01", "2021-03-02", "2021-03-03", "2021-04-01"];

  it("writes every stock unadjusted in a fixed order, sets a refused symbol aside and reports what the provider did not have", async () => {
    const calls: Array<{ batch: string[]; feed: PriceFeed | undefined }> = [];
    const built = await buildRawDaily({ client: client(calls), feed: "sip", year: "2021", sessions, tickers: ["ZZZ", "BBB", "BAD", "AAA", "CCC", "X_DELISTED"], dir: join(dir, "build") });
    expect(calls.every((c) => c.feed === "sip")).toBe(true);
    await extractCsv(built.zipPath, join(dir, "out.csv"), built.csvName);
    expect(await readFile(join(dir, "out.csv"), "utf8")).toBe("ticker,bar_date,open,high,low,close,volume\nAAA,2021-03-01,10,11,9,10,100\nAAA,2021-03-02,10,11,9,10,100\nAAA,2021-04-01,10,11,9,10,100\nBBB,2021-03-01,20,21,19,20,100\n");
    // The Saturday bar is not a session, the impossible CCC bar is not saved, and March 3 came back empty for everyone.
    expect(built).toMatchObject({ rows: 4, stocks: 2, firstDate: "2021-03-01", lastDate: "2021-04-01", missingSessions: ["2021-03-03"], stocksRequested: 5, stocksWithoutBars: 2, rejected: 1, refusedSymbols: 1 });
    expect(await readActivity(built.zipPath)).toEqual([{ ticker: "AAA", month: "2021-03", bars: 2, first: "2021-03-01", last: "2021-03-02" }, { ticker: "AAA", month: "2021-04", bars: 1, first: "2021-04-01", last: "2021-04-01" },
      { ticker: "BBB", month: "2021-03", bars: 1, first: "2021-03-01", last: "2021-03-01" }]);
  });
  it("fails the whole file when a request fails, so a finished file never hides a collection failure", async () => {
    const failing = { getDailyBars: async () => { throw new Error("network down"); } };
    await expect(buildRawDaily({ client: failing, feed: "iex", year: "2021", sessions, tickers: ["AAA"], dir: join(dir, "build") })).rejects.toThrow("network down");
  });

  const options = (over: Partial<RawRunOptions> = {}): RawRunOptions => ({ client: client(), manifest: localManifest(join(dir, "index.json")), drive: null, write: false, feeds: [{ feed: "iex", start: "2021-03-02" }, { feed: "sip", start: "2021-03-01" }],
    sessions, assets: [asset("AAA"), asset("BBB"), asset("OLD", "inactive"), asset("X_DELISTED", "inactive")], cacheDir: join(dir, "cache"), ...over });
  it("keeps each feed in its own files, skips finished years and rebuilds a year once a later session completes", async () => {
    const first = await runRawHistory(options());
    expect(first.files.map((f) => [f.key, f.action, f.rows])).toEqual([["iex-2021", "would-save", 2], ["sip-2021", "would-save", 4]]);
    expect(first.reference).toMatchObject({ action: "would-save", corporateActions: { forward_splits: 1, name_changes: 1 }, symbols: 4, requestable: 3 });
    const index = await localManifest(join(dir, "index.json")).load();
    expect(rawArchiveSpecs(index, "iex")).toMatchObject([{ priceBasis: "raw", feed: "iex", rowCount: 2, firstDate: "2021-03-02" }]);
    expect(() => assertOneBasis([...rawArchiveSpecs(index, "iex"), ...rawArchiveSpecs(index, "sip")])).toThrow("Incompatible");
    const again = await runRawHistory(options());
    expect(again.files.map((f) => f.action)).toEqual(["current", "current"]);
    expect(again.reference.action).toBe("current");
    const later = await runRawHistory(options({ sessions: [...sessions, "2021-04-05"] }));
    expect(later.files.map((f) => f.action)).toEqual(["would-save", "would-save"]);
  });
  it("uploads, reads back and records each file, and reuses an upload left by an interrupted run", async () => {
    const files = new Map<string, Buffer>(), uploads: string[] = [];
    const { writeFile } = await import("node:fs/promises");
    const drive = { find: async (name: string) => files.has(name) ? name : null, upload: async (name: string, path: string) => { files.set(name, await readFile(path)); uploads.push(name); return name; },
      update: async (id: string, path: string) => { files.set(id, await readFile(path)); }, download: async (id: string, to: string) => { await writeFile(to, files.get(id)!, { flag: "wx" }); }, freeBytes: async () => 5e9 };
    const first = await runRawHistory(options({ drive, write: true }));
    expect(first.files.map((f) => f.action)).toEqual(["saved", "saved"]);
    expect(first.reference.action).toBe("saved");
    expect(uploads.filter((n) => n.startsWith("astr-daily-raw-")).length).toBe(2);
    // The index was lost before it was written: the same files are found again and verified instead of being uploaded twice.
    await rm(join(dir, "index.json"), { force: true }); await rm(join(dir, "cache"), { recursive: true, force: true });
    const second = await runRawHistory(options({ drive, write: true }));
    expect(second.files.map((f) => f.action)).toEqual(["reused", "reused"]);
    expect(uploads.filter((n) => n.startsWith("astr-daily-raw-")).length).toBe(2);
    const low = await runRawHistory(options({ drive: { ...drive, freeBytes: async () => 1e6 }, write: true, sessions: [...sessions, "2021-04-05"] }));
    expect(low.stopped).toContain("MB free");
    expect(low.files).toEqual([]);
  });
});

describe("stock list", () => {
  it("labels security types from the name only as an inference", () => {
    expect(inferSecurityType("SPDR S&P 500 ETF Trust")).toBe("fund");
    expect(inferSecurityType("GOLDENSTONE ACQUISITION LTD RT")).toBe("right");
    expect(inferSecurityType("Acme Corp Warrant")).toBe("warrant");
    expect(inferSecurityType("Apple Inc. Common Stock")).toBe("common_or_other");
  });
  it("lists every record, trading or not, with first and last bars per feed and symbol changes", async () => {
    const built = await buildUniverse({ assets: [asset("ELV"), asset("ANTM", "inactive", 'Anthem, Inc. "old"'), asset("X_DELISTED", "inactive")], renames: [{ from: "ANTM", to: "ELV", date: "2022-06-28" }],
      spans: new Map([["ELV", { iex: { first: "2022-06-28", last: "2026-12-24" } }], ["ANTM", { sip: { first: "2020-01-02", last: "2022-06-27" } }]]), asOf: "2026-12-24", dir });
    await extractCsv(built.zipPath, join(dir, "u.csv"), UNIVERSE_ENTRY);
    const lines = (await readFile(join(dir, "u.csv"), "utf8")).trim().split("\n");
    expect(lines[1]).toBe('ANTM,"Anthem, Inc. ""old""",NYSE,inactive,false,common_or_other,true,,,2020-01-02,2022-06-27,,ELV@2022-06-28,id-ANTM-inactive');
    expect(lines[2]).toBe("ELV,ELV Inc. Common Stock,NYSE,active,true,common_or_other,true,2022-06-28,2026-12-24,,,ANTM@2022-06-28,,id-ELV-active");
    expect(lines[3]).toContain("X_DELISTED,");
    expect(lines[3]).toContain(",false,,,,,,,id-X_DELISTED-inactive");
    expect(built).toMatchObject({ symbols: 3, requestable: 2 });
  });
});
