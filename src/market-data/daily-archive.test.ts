import { copyFile, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { ArchiveSpec } from "./archive-registry.js";
import { BAR_HEADER } from "./bar-csv.js";
import { archiveDaily, LEGACY_ID, mergeDailyCsv, type DailyArchiveRecord, type DailyArchiveStore } from "./daily-archive.js";
import { checkDriveAccess, driveFromEnv, type OwnerDrive } from "./drive-client.js";
import type { DailyBar } from "./types.js";

const bar = (ticker: string, bar_date: string, close = 10): DailyBar => ({ ticker, bar_date, open: close, high: close + 1, low: close - 1, close, volume: 100 });
const base: ArchiveSpec = { priceBasis: "mixed_legacy", id: "daily-2020-2026-complete-v1", driveFileId: "original", zipSha256: "a".repeat(64), csvName: "base.csv", csvSha256: "b".repeat(64), rowCount: 3, tickerCount: 2, firstDate: "2026-12-07", lastDate: "2026-12-08" };
const SEED = `${BAR_HEADER}\nNKE,2026-12-07,10,11,9,10,100\nNKE,2026-12-08,10.50,11,9,10,100\nSPY,2026-12-08,10,11,9,10,100\n`;
let dir: string, seedPath: string;
beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), "astr-daily-")); seedPath = join(dir, "seed.csv"); await writeFile(seedPath, SEED); });
afterEach(async () => { await rm(dir, { recursive: true, force: true }); });

function memory(bars: DailyBar[]) {
  const state = { bars, records: [] as DailyArchiveRecord[] };
  const inside = (start: string, end: string | null) => state.bars.filter((b) => b.bar_date >= start && (!end || b.bar_date <= end));
  const store: DailyArchiveStore = { records: async () => state.records.map((r) => ({ ...r })), save: async (r) => { state.records = [...state.records.filter((x) => x.id !== r.id), r]; },
    countBars: async (s, e) => inside(s, e).length, readBars: async (s, e) => inside(s, e) };
  return { state, store };
}
/** A folder standing in for Google Drive. `corruptNext` damages the next written file once, as a bad transfer would. */
function fakeDrive() {
  const files = new Map<string, string>(), log: string[] = []; let n = 0;
  const flags = { corruptNext: false };
  const put = async (id: string, path: string) => { const to = join(dir, `drive-${n++}`); await copyFile(path, to); if (flags.corruptNext) { flags.corruptNext = false; await writeFile(to, "damaged"); } files.set(id, to); };
  const drive: OwnerDrive = {
    find: async (name) => files.has(name) ? name : null,
    upload: async (name, path) => { log.push(`upload ${name}`); await put(name, path); return name; },
    update: async (id, path) => { log.push(`update ${id}`); if (id === "original") throw new Error("The original archive must never be written"); await put(id, path); },
    remove: async (id) => { log.push(`remove ${id}`); files.delete(id); },
    download: async (id, to) => { await copyFile(files.get(id)!, to); },
    info: async () => null, scopes: async () => [], freeBytes: async () => null,
  };
  return { drive, files, log, flags };
}
const options = (m: ReturnType<typeof memory>, d: ReturnType<typeof fakeDrive> | null, write = true, extra: { safeZipBytes?: number } = {}) =>
  ({ store: m.store, drive: d?.drive ?? null, write, workDir: join(dir, "work"), base, baseCsv: async () => seedPath, ...extra });

describe("merging daily bars into an archive", () => {
  it("keeps every existing line byte for byte, adds only new bars in order and writes shared bars once", async () => {
    const out = join(dir, "out.csv");
    const result = await mergeDailyCsv(seedPath, [bar("SPY", "2026-12-15"), bar("AAPL", "2026-12-15"), bar("NKE", "2026-12-08", 10), { ...bar("NKE", "2026-12-08"), open: 10.5 }].slice(0, 2).concat({ ...bar("NKE", "2026-12-08"), open: 10.5 }), out);
    expect(result).toMatchObject({ rows: 5, tickers: 3, first: "2026-12-07", last: "2026-12-15", added: 2, duplicates: 1 });
    expect(await readFile(out, "utf8")).toBe(`${BAR_HEADER}\nAAPL,2026-12-15,10,11,9,10,100\nNKE,2026-12-07,10,11,9,10,100\nNKE,2026-12-08,10.50,11,9,10,100\nSPY,2026-12-08,10,11,9,10,100\nSPY,2026-12-15,10,11,9,10,100\n`);
  });
  it("stops when the archive and the database disagree about a price, or the same bar is stored twice", async () => {
    await expect(mergeDailyCsv(seedPath, [bar("SPY", "2026-12-08", 99)], join(dir, "a.csv"))).rejects.toThrow("Conflicting prices for SPY 2026-12-08");
    await expect(mergeDailyCsv(null, [bar("SPY", "2026-12-15"), bar("SPY", "2026-12-15")], join(dir, "b.csv"))).rejects.toThrow("Duplicate stored bar");
  });
});

describe("Saturday daily backup", () => {
  it("builds ASTR's own updated 2020-2026 copy without writing the original, then extends it in place", async () => {
    const m = memory([bar("SPY", "2026-12-08"), bar("SPY", "2026-12-15"), bar("AAPL", "2026-12-15")]), d = fakeDrive();
    const first = await archiveDaily(options(m, d));
    expect(first.errors).toEqual([]);
    expect(first.volumes).toMatchObject([{ id: LEGACY_ID, action: "created", added: 2, duplicatesPrevented: 1, rows: 5, stocks: 3, lastDate: "2026-12-15" }]);
    expect(m.state.records[0]).toMatchObject({ supersedes: base.id, range_end: "2026-12-31", database_rows: 3, rows_in_database: true });
    expect((await archiveDaily(options(m, d))).volumes[0]!.action).toBe("unchanged");
    m.state.bars.push(bar("SPY", "2026-12-31"));
    const second = await archiveDaily(options(m, d));
    expect(second.volumes).toMatchObject([{ action: "updated", added: 1, duplicatesPrevented: 3, rows: 6, lastDate: "2026-12-31" }]);
    expect(d.log).toEqual(["upload astr_daily_bars_2020_2026_complete_updated.zip", "update astr_daily_bars_2020_2026_complete_updated.zip"]);
  });
  it("starts a separate file on 2027-01-01, keeps adding to it, and starts the next one only when it is full", async () => {
    const m = memory([bar("SPY", "2027-01-04"), bar("SPY", "2027-01-05")]), d = fakeDrive();
    expect((await archiveDaily(options(m, d))).volumes).toMatchObject([{ id: "daily-from-2027-01-01", fileName: "astr_daily_bars_from_2027-01-01.zip", action: "created", added: 2, closed: false }]);
    m.state.bars.push(bar("SPY", "2027-01-06"));
    expect((await archiveDaily(options(m, d, true, { safeZipBytes: 1 }))).volumes).toMatchObject([{ id: "daily-from-2027-01-01", action: "updated", added: 1, rows: 3, closed: true }]);
    m.state.bars.push(bar("SPY", "2027-01-07"));
    expect((await archiveDaily(options(m, d))).volumes).toMatchObject([{ id: "daily-from-2027-01-07", action: "created", rows: 1 }]);
    expect(m.state.records.map((r) => [r.id, r.status, r.range_end])).toEqual([["daily-from-2027-01-01", "closed", "2027-01-06"], ["daily-from-2027-01-07", "open", null]]);
  });
  it("uploads and records nothing in a dry run or without Drive", async () => {
    const m = memory([bar("SPY", "2026-12-15")]), d = fakeDrive();
    expect((await archiveDaily(options(m, d, false))).volumes).toMatchObject([{ action: "would-create", added: 1, rows: 4 }]);
    expect((await archiveDaily(options(m, null))).volumes).toMatchObject([{ action: "would-create" }]);
    expect(d.log).toEqual([]); expect(m.state.records).toEqual([]);
  });
  it("restores the previous verified version and keeps the old record when an upload does not read back exactly", async () => {
    const m = memory([bar("SPY", "2026-12-15")]), d = fakeDrive();
    await archiveDaily(options(m, d));
    const before = { ...m.state.records[0]! }, good = await readFile(d.files.get(before.file_name)!);
    m.state.bars.push(bar("SPY", "2026-12-16")); d.flags.corruptNext = true;
    const report = await archiveDaily(options(m, d));
    expect(report.errors[0]).toContain("the previous verified version was restored");
    expect(m.state.records[0]).toEqual(before);
    expect((await readFile(d.files.get(before.file_name)!)).equals(good)).toBe(true);
    expect((await archiveDaily(options(m, d))).volumes).toMatchObject([{ action: "updated", rows: 5 }]);
  });
});

describe("Google sign-in and permissions", () => {
  const google = (o: { scope: string; visible: boolean; denySignIn?: boolean }) => {
    const calls: string[] = [], stored = new Map<string, Buffer>();
    const fetchImpl = (async (input: string | URL, init?: RequestInit) => {
      const url = String(input), method = init?.method ?? "GET"; calls.push(`${method} ${url.split("?")[0]}`);
      if (url.endsWith("/token")) return o.denySignIn ? new Response('{"error":"invalid_grant"}', { status: 400 }) : Response.json({ access_token: "t", expires_in: 3600 });
      if (url.endsWith("/tokeninfo")) return Response.json({ scope: o.scope });
      if (url.includes("/about")) return Response.json({ storageQuota: { limit: "15000000000", usage: "5000000000" } });
      if (url.includes("uploadType=resumable")) return new Response("{}", { headers: { location: `https://upload.example/${method === "PATCH" ? "tmp1" : "new"}` } });
      if (url.startsWith("https://upload.example")) { stored.set("tmp1", Buffer.from(init!.body as Buffer)); return Response.json({ id: "tmp1" }); }
      if (method === "DELETE") { stored.delete("tmp1"); return new Response(null, { status: 204 }); }
      if (url.includes("alt=media")) return new Response(new Uint8Array(stored.get("tmp1")!));
      if (!o.visible) return new Response("{}", { status: 404 });
      return Response.json(url.includes("/files/folder1") ? { name: "ASTR", mimeType: "application/vnd.google-apps.folder", capabilities: { canAddChildren: true } } : { name: "a.zip", mimeType: "application/zip", size: "64000000", capabilities: { canDownload: true, canEdit: true } });
    }) as typeof fetch;
    return { calls, stored, drive: driveFromEnv({ GDRIVE_CLIENT_ID: "a", GDRIVE_CLIENT_SECRET: "b", GDRIVE_REFRESH_TOKEN: "c", GDRIVE_FOLDER_ID: "folder1" }, fetchImpl)! };
  };
  const check = (drive: OwnerDrive) => checkDriveAccess(drive, { archiveFileId: "file1", folderId: "folder1", temporaryFile: true, workDir: join(dir, "access") });
  it("confirms read and update on the existing archive, file creation in the folder, and cleans up its temporary file", async () => {
    const g = google({ scope: "https://www.googleapis.com/auth/drive", visible: true }), report = await check(g.drive);
    expect(report).toMatchObject({ ok: true, reach: "full", archive: { visible: true, canRead: true, canUpdate: true, megabytes: 64 }, folder: { visible: true, canCreateFiles: true },
      temporaryFile: { uploaded: true, readBackMatches: true, updateMatches: true, removed: true }, freeDriveMegabytes: 10000 });
    expect(g.stored.size).toBe(0);
    expect(g.calls.filter((c) => c.endsWith("/token"))).toHaveLength(1);
  });
  it("explains that app-only permission cannot reach files made by hand, and uploads nothing", async () => {
    const g = google({ scope: "https://www.googleapis.com/auth/drive.file", visible: false }), report = await check(g.drive);
    expect(report).toMatchObject({ ok: false, reach: "app-files-only", archive: { visible: false }, folder: { visible: false }, temporaryFile: { tested: false } });
    expect(report.problems.join(" ")).toContain("only see files ASTR itself created");
    expect(g.calls.some((c) => c.startsWith("POST https://www.googleapis.com/upload"))).toBe(false);
  });
  it("reports an expired or revoked sign-in in plain words", async () => {
    const report = await check(google({ scope: "", visible: true, denySignIn: true }).drive);
    expect(report.signedIn).toBe(false); expect(report.problems[0]).toContain("expire after 7 days");
  });
});
