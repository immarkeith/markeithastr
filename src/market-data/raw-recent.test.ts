import { copyFile, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import type { PriceFeed } from "./alpaca.js";
import { emptyManifest, localManifest, rawArchiveSpecs, type RawDailyEntry } from "./raw-history.js";
import { updateRecentRaw } from "./raw-recent.js";

let dir: string;
beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), "astr-recent-")); });
afterEach(async () => { await rm(dir, { recursive: true, force: true }); });
const year = (rangeEnd: string): RawDailyEntry => ({ fileId: "year", fileName: "y.zip", zipSha256: "a".repeat(64), zipBytes: 1, verifiedAt: "", feed: "sip", year: "2026", csvName: "y.csv", csvSha256: "b".repeat(64), rows: 1, stocks: 1, firstDate: "2026-01-02", lastDate: rangeEnd,
  rangeStart: "2026-01-02", rangeEnd, sessionsExpected: 1, missingSessions: [], stocksRequested: 1, stocksWithoutBars: 0 });
function fakeDrive() {
  const files = new Map<string, string>(), removed: string[] = []; let n = 0;
  return { files, removed, find: async () => null, upload: async (_name: string, path: string) => { const id = `f${++n}`, copy = join(dir, id); await copyFile(path, copy); files.set(id, copy); return id; },
    download: async (id: string, to: string) => copyFile(files.get(id)!, to), freeBytes: async () => 1e10, remove: async (id: string) => { removed.push(id); files.delete(id); } };
}
const client = (skip = "") => ({ getDailyBars: async (batch: string[], start: string, end: string, _b?: (t: string) => void, feed?: PriceFeed) => batch.flatMap((ticker) => ["2026-12-24", "2026-12-28", "2026-12-29", "2027-01-04"].filter((d) => d >= start && d < end && d !== skip)
  .map((bar_date) => ({ ticker: feed === "sip" ? ticker : "WRONG", bar_date, open: 1, high: 1, low: 1, close: 1, volume: 1 }))), getCorporateActions: async () => [] });
const run = async (drive: ReturnType<typeof fakeDrive>, sessions: string[], skip = "") => updateRecentRaw({ client: client(skip), manifest: localManifest(join(dir, "index.json")), drive, write: true, feeds: ["sip"], sessions, tickers: ["AAA"], workDir: join(dir, "work") });
const saved = async () => localManifest(join(dir, "index.json")).load();

it("continues the yearly file day by day, one month file at a time, and removes only the shorter file it replaced", async () => {
  await localManifest(join(dir, "index.json")).save({ ...emptyManifest(), daily: { "sip-2026": year("2026-12-24") } });
  const drive = fakeDrive();
  await run(drive, ["2026-12-24", "2026-12-28"]);
  expect((await run(drive, ["2026-12-24", "2026-12-28"])).files[0]?.action).toBe("current");
  await run(drive, ["2026-12-24", "2026-12-28", "2026-12-29", "2027-01-04"]);
  expect(drive.removed).toEqual(["f1"]);
  // No session is in two files, and none is skipped.
  expect(rawArchiveSpecs(await saved(), "sip").map((s) => [s.id, s.firstDate, s.lastDate])).toEqual([["daily-raw-sip-2026", "2026-01-02", "2026-12-24"], ["daily-raw-sip-2026-12", "2026-12-28", "2026-12-29"], ["daily-raw-sip-2027-01", "2027-01-04", "2027-01-04"]]);
  expect(await readFile(join(dir, "index.json"), "utf8")).toContain("recent");
});
it("leaves out a month file once a rebuilt yearly file covers it", async () => {
  const m = { ...emptyManifest(), daily: { "sip-2026": year("2026-12-31") }, recent: { "sip-2026-12": { ...year("2026-12-29"), year: "2026-12", rangeStart: "2026-12-28", firstDate: "2026-12-28" } } };
  expect(rawArchiveSpecs(m, "sip")).toHaveLength(1);
});
it("keeps the existing file when the newest session is not available from the provider", async () => {
  await localManifest(join(dir, "index.json")).save({ ...emptyManifest(), daily: { "sip-2026": year("2026-12-24") } });
  const drive = fakeDrive();
  await run(drive, ["2026-12-24", "2026-12-28"]);
  await expect(run(drive, ["2026-12-24", "2026-12-28", "2026-12-29"], "2026-12-29")).rejects.toThrow("existing file was kept");
  expect(drive.removed).toEqual([]);
  expect((await saved()).recent?.["sip-2026-12"]?.rangeEnd).toBe("2026-12-28");
});
