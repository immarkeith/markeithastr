import { copyFile, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { driveFromEnv } from "./drive-client.js";
import { archiveIntraday, planArchive, type ArchiveRecord, type DriveStore, type IntradayArchiveStore, type Qualification } from "./intraday-archive.js";
import { graphBars, loadIntradayHistory } from "./intraday-history.js";
import { easternDate } from "./calendar.js";
import type { IntradayBar } from "./types.js";

/** Three fifteen-minute bars for two stocks on one trading date (9:30, 9:45, 10:00 Eastern in winter). */
const session = (date: string, tickers = ["NKE", "SPY"]): IntradayBar[] => tickers.flatMap((ticker, t) => ["14:30", "14:45", "15:00"].map((time, i) =>
  ({ ticker, bar_time: `${date}T${time}:00.000Z`, open: 10 + t + i, high: 11 + t + i, low: 9.5 + t + i, close: 10.25 + t + i, volume: 100 * (i + 1) })));
function memory(bars: IntradayBar[], qualifications: Qualification[] = []) {
  const state = { bars: [...bars], qualifications: [...qualifications], archives: [] as ArchiveRecord[] };
  const of = (s: string) => state.bars.filter((b) => easternDate(new Date(b.bar_time)) === s);
  const store: IntradayArchiveStore = {
    sessionCounts: async () => { const m = new Map<string, number>(); for (const b of state.bars) { const s = easternDate(new Date(b.bar_time)); m.set(s, (m.get(s) ?? 0) + 1); } return m; },
    readSession: async (s) => of(s).sort((a, b) => a.ticker.localeCompare(b.ticker) || a.bar_time.localeCompare(b.bar_time)),
    readQualifications: async (first, last) => state.qualifications.filter((q) => q.session_date >= first && q.session_date <= last),
    archives: async () => state.archives.map((a) => ({ ...a })),
    saveArchive: async (r) => { state.archives = [...state.archives.filter((a) => a.id !== r.id), r]; },
    setStatus: async (id, status, prunedAt) => { const a = state.archives.find((r) => r.id === id)!; a.status = status; a.pruned_at = prunedAt; },
    deleteSession: async (s) => { const n = of(s).length; state.bars = state.bars.filter((b) => easternDate(new Date(b.bar_time)) !== s); return n; },
    deleteQualifications: async (first, last) => { const keep = state.qualifications.filter((q) => q.session_date < first || q.session_date > last), n = state.qualifications.length - keep.length; state.qualifications = keep; return n; },
  };
  const source = { archives: store.archives, readRange: async (start: string, end: string, tickers?: string[]) => state.bars.filter((b) => b.bar_time >= start && b.bar_time < end && (!tickers || tickers.includes(b.ticker))) };
  return { state, store, source };
}
let dir: string;
beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), "astr-archive-")); });
afterEach(async () => { await rm(dir, { recursive: true, force: true }); });
/** A folder standing in for Google Drive. */
function fakeDrive(corrupt = false) {
  const files = new Map<string, string>(); let uploads = 0;
  const drive: DriveStore = {
    find: async (name) => files.has(name) ? name : null,
    upload: async (name, path) => { const to = join(dir, `drive-${name}`); await copyFile(path, to); if (corrupt) await writeFile(to, Buffer.concat([await readFile(to), Buffer.from("x")])); files.set(name, to); uploads++; return name; },
    download: async (id, to) => { await copyFile(files.get(id)!, to); },
  };
  return { drive, files, uploads: () => uploads };
}
const SATURDAY = new Date("2026-12-26T14:00:00Z");
const week = () => [...session("2026-12-21"), ...session("2026-12-22"), ...session("2026-12-23")];
const run = (store: IntradayArchiveStore, drive: DriveStore | null, now = SATURDAY, write = true, cleanup = { allowed: true, reason: "" }) => archiveIntraday({ store, drive, now, write, cleanup, workDir: join(dir, "work") });

describe("Saturday fifteen-minute archive", () => {
  it("archives finished sessions, verifies the Drive copy and keeps every row inside the 30-day window", async () => {
    const m = memory(week(), [{ session_date: "2026-12-21", ticker: "NKE", qualified_at: "2026-12-21T15:02:10.000Z", reasons: ["sports"] }]), d = fakeDrive();
    const report = await run(m.store, d.drive);
    expect(report.archived).toEqual([expect.objectContaining({ month: "2026-12", sessions: 3, rows: 18, stocks: 2, qualifications: 1, reused: false })]);
    expect(m.state.archives[0]).toMatchObject({ status: "verified", row_count: 18, ticker_count: 2, first_session: "2026-12-21", last_session: "2026-12-23", sessions: { "2026-12-21": 6, "2026-12-22": 6, "2026-12-23": 6 }, first_bar_time: "2026-12-21T14:30:00.000Z", last_bar_time: "2026-12-23T15:00:00.000Z" });
    expect(report.pruned).toEqual([]); expect(m.state.bars).toHaveLength(18);
    // A second run finds everything covered: no new file, nothing deleted.
    const again = await run(m.store, d.drive);
    expect(again.archived).toEqual([]); expect(d.uploads()).toBe(1); expect(m.state.bars).toHaveLength(18);
  });
  it("splits by month and never archives a session that has not finished", async () => {
    const m = memory([...session("2026-12-31"), ...session("2027-01-04"), ...session("2027-01-09")]);
    const report = await run(m.store, fakeDrive().drive, new Date("2027-01-09T14:00:00Z"));
    expect(report.archived.map((a) => [a.month, a.sessions])).toEqual([["2026-12", 1], ["2027-01", 1]]);
  });
  it("deletes only verified sessions that are entirely older than 30 days, and exactly the archived rows", async () => {
    const m = memory([...week(), ...session("2027-01-20")], [{ session_date: "2026-12-22", ticker: "SPY", qualified_at: "2026-12-22T14:47:00.000Z", reasons: ["market"] }]), d = fakeDrive();
    await run(m.store, d.drive);
    // 29 days after the last archived session: still inside the window.
    expect((await run(m.store, d.drive, new Date("2027-01-21T14:00:00Z"))).pruned).toEqual([]);
    const report = await run(m.store, d.drive, new Date("2027-01-23T14:00:00Z"));
    expect(report.pruned).toEqual([expect.objectContaining({ rows: 18, qualifications: 1 })]);
    expect(m.state.archives.find((a) => a.month === "2026-12")).toMatchObject({ status: "pruned" });
    expect(m.state.bars.map((b) => b.bar_time.slice(0, 10))).toEqual(Array(6).fill("2027-01-20")); expect(m.state.qualifications).toEqual([]);
  });
  it("records and deletes nothing when the Drive copy does not match", async () => {
    const m = memory(week());
    await expect(run(m.store, fakeDrive(true).drive, new Date("2027-02-20T14:00:00Z"))).rejects.toThrow("fingerprint mismatch");
    expect(m.state.archives).toEqual([]); expect(m.state.bars).toHaveLength(18);
  });
  it("still copies but deletes nothing while a Saturday audit is unfinished, then cleans up once it passes", async () => {
    const m = memory(week()), d = fakeDrive(), later = new Date("2027-02-20T14:00:00Z");
    const held = await run(m.store, d.drive, later, true, { allowed: false, reason: "the audit is missing 2027-02-17" });
    expect(held.archived).toHaveLength(1); expect(held.pruned).toEqual([]); expect(held.cleanupHeld).toContain("2027-02-17"); expect(m.state.bars).toHaveLength(18);
    expect((await run(m.store, d.drive, later)).pruned).toEqual([expect.objectContaining({ rows: 18 })]); expect(m.state.bars).toEqual([]);
  });
  it("blocks cleanup when a verified Drive file later goes missing or changes", async () => {
    const m = memory(week()), d = fakeDrive();
    await run(m.store, d.drive);
    await writeFile([...d.files.values()][0]!, "damaged");
    const report = await run(m.store, d.drive, new Date("2027-02-20T14:00:00Z"));
    expect(report.pruned).toEqual([]); expect(report.blocked[0]!.reason).toContain("re-verification"); expect(m.state.bars).toHaveLength(18);
  });
  it("without Drive or without --write it only checks: nothing uploaded, recorded or deleted", async () => {
    const m = memory(week()), d = fakeDrive();
    for (const report of [await run(m.store, null, new Date("2027-02-20T14:00:00Z")), await run(m.store, d.drive, new Date("2027-02-20T14:00:00Z"), false)]) {
      expect(report).toMatchObject({ written: false, archived: [], pruned: [] }); expect(report.wouldArchive[0]).toMatchObject({ rows: 18, sessions: 3 });
    }
    expect(d.uploads()).toBe(0); expect(m.state.archives).toEqual([]); expect(m.state.bars).toHaveLength(18);
  });
  it("re-archives a session that gained bars later, and never trusts a database that holds fewer bars than the archive", async () => {
    const m = memory(week()), d = fakeDrive();
    await run(m.store, d.drive);
    const first = m.state.archives[0]!.id;
    m.state.bars.push({ ticker: "DIS", bar_time: "2026-12-22T15:15:00.000Z", open: 90, high: 91, low: 89, close: 90.5, volume: 7 });
    const report = await run(m.store, d.drive, new Date("2027-02-20T14:00:00Z"));
    expect(report.superseded).toEqual([first]); expect(report.archived[0]).toMatchObject({ rows: 19, stocks: 3 });
    expect(report.pruned).toEqual([expect.objectContaining({ rows: 19 })]); expect(m.state.bars).toEqual([]);
    const short = memory(week()), drive = fakeDrive();
    await run(short.store, drive.drive);
    short.state.bars.pop();
    const guarded = await run(short.store, drive.drive, new Date("2027-02-20T14:00:00Z"));
    expect(guarded.blocked[0]!.reason).toContain("fewer bars"); expect(guarded.pruned).toEqual([]); expect(guarded.archived).toEqual([]); expect(short.state.bars).toHaveLength(17);
    expect(planArchive(new Map([["2026-12-21", 6]]), [], "2026-12-21").batches).toEqual([]);
  });
});

describe("on-demand history and graph detail", () => {
  it("joins cleaned-up archive months with the database into one deduplicated set, fetching only the months needed", async () => {
    const m = memory([...week(), ...session("2027-01-20")]), d = fakeDrive();
    await run(m.store, d.drive, new Date("2027-01-23T14:00:00Z"));
    const downloads: string[] = [], drive: DriveStore = { ...d.drive, download: async (id, to) => { downloads.push(id); await d.drive.download(id, to); } };
    const all = await loadIntradayHistory({ start: "2026-12-22T00:00:00Z", end: "2027-02-01T00:00:00Z", tickers: ["SPY"], source: m.source, drive, cacheDir: join(dir, "cache") });
    expect(all.bars.map((b) => b.bar_time.slice(0, 10))).toEqual([...Array(3).fill("2026-12-22"), ...Array(3).fill("2026-12-23"), ...Array(3).fill("2027-01-20")]);
    expect(new Set(all.bars.map((b) => b.ticker))).toEqual(new Set(["SPY"])); expect(all.fromArchive).toBe(6); expect(downloads).toHaveLength(1);
    // Recent ranges never touch Drive, and a verified cached month is not downloaded twice.
    await loadIntradayHistory({ start: "2027-01-20T00:00:00Z", end: "2027-01-21T00:00:00Z", source: m.source, drive, cacheDir: join(dir, "cache") });
    await loadIntradayHistory({ start: "2026-12-21T00:00:00Z", end: "2026-12-22T00:00:00Z", source: m.source, drive: null, cacheDir: join(dir, "cache") });
    expect(downloads).toHaveLength(1);
    await expect(loadIntradayHistory({ start: "2026-12-21T00:00:00Z", end: "2026-12-22T00:00:00Z", source: m.source, drive: null, cacheDir: join(dir, "empty") })).rejects.toThrow("only in Google Drive");
  });
  it("shows fifteen-minute detail for 90 days, hourly to one year and daily beyond, without storing either", () => {
    const now = new Date("2027-06-01T12:00:00Z");
    const view = graphBars([...session("2026-05-20", ["SPY"]), ...session("2027-01-20", ["SPY"]), ...session("2027-05-20", ["SPY"])], now);
    expect(view.map((b) => [b.bar_time, b.detail, b.volume])).toEqual([
      ["2026-05-20T00:00:00.000Z", "1Day", 600],
      ["2027-01-20T14:00:00.000Z", "1Hour", 300], ["2027-01-20T15:00:00.000Z", "1Hour", 300],
      ["2027-05-20T14:30:00.000Z", "15Min", 100], ["2027-05-20T14:45:00.000Z", "15Min", 200], ["2027-05-20T15:00:00.000Z", "15Min", 300]]);
  });
});

describe("Google Drive access", () => {
  it("is off without the owner's credentials and signs in with a refresh token when they are set", async () => {
    expect(driveFromEnv({})).toBeNull(); expect(driveFromEnv({ GDRIVE_SERVICE_ACCOUNT_KEY: "{}", GDRIVE_FOLDER_ID: "f" })).toBeNull();
    const calls: string[] = [];
    const fetchImpl = (async (input: string | URL, init?: RequestInit) => {
      const url = String(input); calls.push(`${init?.method ?? "GET"} ${url.split("?")[0]}`);
      if (url.includes("oauth2")) { expect(String(init?.body)).toContain("grant_type=refresh_token"); return Response.json({ access_token: "t", expires_in: 3600 }); }
      expect((init?.headers as Record<string, string>)["Authorization"]).toBe("Bearer t");
      if (url.includes("uploadType=resumable")) return new Response("{}", { headers: { location: "https://upload.example/session" } });
      if (url.startsWith("https://upload.example")) return Response.json({ id: "file1" });
      return Response.json({ files: url.includes("apps.folder") ? [{ id: "folder1" }] : [] });
    }) as typeof fetch;
    const drive = driveFromEnv({ GDRIVE_CLIENT_ID: "a", GDRIVE_CLIENT_SECRET: "b", GDRIVE_REFRESH_TOKEN: "c" }, fetchImpl)!;
    const path = join(dir, "a.zip"); await writeFile(path, "zip");
    expect(await drive.find("astr-15m-2026-12.zip")).toBeNull(); expect(await drive.upload("astr-15m-2026-12.zip", path)).toBe("file1");
    await expect(drive.find("bad name'")).rejects.toThrow("Unsafe");
    expect(calls.filter((c) => c.includes("oauth2"))).toHaveLength(1);
  });
});
