import { once } from "node:events";
import { createWriteStream } from "node:fs";
import { mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { ZipFile } from "yazl";
import type { AlpacaAsset, CorporateAction, PriceFeed } from "./alpaca.js";
import { extractCsv, sha256File } from "./archive-client.js";
import type { ArchiveSpec } from "./archive-registry.js";
import { BAR_HEADER, validateBar } from "./bar-csv.js";
import { addUtcDays } from "./calendar.js";
import type { OwnerDrive } from "./drive-client.js";
import { chunks } from "./gaps.js";
import { writeLines } from "./intraday-archive.js";
import type { DailyBar } from "./types.js";

/** Symbols the price service accepts. Placeholder codes for delisted shares, rights and escrow lines are listed in the stock list but cannot be priced. */
export const REQUESTABLE = /^[A-Z][A-Z0-9.-]{0,14}$/;
export const MANIFEST_NAME = "astr-raw-history-index.json", ACTIVITY_ENTRY = "activity.csv", ACTIONS_ENTRY = "corporate-actions.jsonl", UNIVERSE_ENTRY = "universe.csv";
const ACTIVITY_HEADER = "ticker,month,bars,first_date,last_date";
export const UNIVERSE_HEADER = "symbol,name,exchange,status,tradable,security_type_inferred,price_history_requestable,first_bar_iex,last_bar_iex,first_bar_sip,last_bar_sip,renamed_from,renamed_to,asset_id";

export interface RawFile { fileId: string; fileName: string; zipSha256: string; zipBytes: number; verifiedAt: string }
export interface RawDailyEntry extends RawFile {
  feed: PriceFeed; year: string; csvName: string; csvSha256: string; rows: number; stocks: number; firstDate: string; lastDate: string;
  /** First and last trading session the file was built to cover; a later last session means the year is rebuilt as a new file. */
  rangeStart: string; rangeEnd: string; sessionsExpected: number;
  /** Trading sessions for which the provider returned no bar for any stock. Anything listed here needs checking. */
  missingSessions: string[];
  stocksRequested: number;
  /** Stocks asked for that the provider confirmed it has no bar for in this period: not a collection failure. */
  stocksWithoutBars: number;
}
/**
 * The index of ASTR's raw-price history, kept as one small file beside the price files in the owner's Drive. Every price file it
 * lists is unadjusted; splits and dividends live in the separate corporate-action file, never inside the prices.
 */
export interface RawManifest {
  version: 1; priceBasis: "raw"; daily: Record<string, RawDailyEntry>;
  corporateActions: (RawFile & { start: string; end: string; counts: Record<string, number> }) | null;
  universe: (RawFile & { asOf: string; symbols: number }) | null;
  /** Month files that continue the yearly ones day by day, keyed feed-YYYY-MM. Only sessions after the yearly file ends are in them. */
  recent?: Record<string, RawDailyEntry>;
  /** Splits, dividends and the rest since the main corporate-action file ends. */
  recentActions?: (RawFile & { start: string; end: string; counts: Record<string, number> }) | null;
  /** Files replaced by a newer build. They stay in Drive; nothing is deleted. */
  retired: Array<{ fileName: string; fileId: string; retiredAt: string }>;
}
export const emptyManifest = (): RawManifest => ({ version: 1, priceBasis: "raw", daily: {}, corporateActions: null, universe: null, retired: [] });
export function parseManifest(text: string): RawManifest {
  const m = JSON.parse(text) as Partial<RawManifest> | null;
  if (!m || m.version !== 1 || m.priceBasis !== "raw" || !m.daily || typeof m.daily !== "object" || !Array.isArray(m.retired)) throw new Error("The raw-history index is not readable; nothing was changed");
  return { version: 1, priceBasis: "raw", daily: m.daily, corporateActions: m.corporateActions ?? null, universe: m.universe ?? null, retired: m.retired,
    ...(m.recent ? { recent: m.recent } : {}), ...(m.recentActions ? { recentActions: m.recentActions } : {}) };
}
/**
 * Raw daily files of one feed as archive registrations: the yearly files, then the month files that continue them. They carry
 * their basis and feed, so the history reader refuses to mix them with anything else. A month file whose sessions a rebuilt
 * yearly file now covers is left out, so no session is ever read twice.
 */
export function rawArchiveSpecs(m: RawManifest, feed: PriceFeed): ArchiveSpec[] {
  const years = Object.values(m.daily).filter((e) => e.feed === feed), covered = years.map((e) => e.rangeEnd).sort().at(-1) ?? "";
  const months = Object.values(m.recent ?? {}).filter((e) => e.feed === feed && e.rangeEnd > covered);
  for (const e of months) if (e.rangeStart <= covered) throw new Error(`Raw daily month file ${e.year} overlaps the yearly file; run the daily raw update once to rebuild it`);
  return [...years, ...months].sort((a, b) => a.rangeStart < b.rangeStart ? -1 : 1).map((e) => ({
    priceBasis: "raw", feed, id: `daily-raw-${feed}-${e.year}`, driveFileId: e.fileId, zipSha256: e.zipSha256, csvName: e.csvName, csvSha256: e.csvSha256, rowCount: e.rows, tickerCount: e.stocks, firstDate: e.firstDate, lastDate: e.lastDate }));
}

export interface ManifestStore { load(): Promise<RawManifest>; save(m: RawManifest): Promise<void> }
export function localManifest(path: string): ManifestStore {
  return {
    async load() { try { return parseManifest(await readFile(path, "utf8")); } catch (error) { if ((error as { code?: string }).code === "ENOENT") return emptyManifest(); throw error; } },
    async save(m) { await writeFile(path, JSON.stringify(m, null, 1)); },
  };
}
/** The index in Drive is replaced in place and read back; a copy that does not match what was written stops the run. */
export function driveManifest(drive: Pick<OwnerDrive, "find" | "upload" | "update" | "download">, workDir: string): ManifestStore {
  let id: string | null | undefined;
  return {
    async load() {
      await mkdir(workDir, { recursive: true });
      id = await drive.find(MANIFEST_NAME);
      if (!id) return emptyManifest();
      const path = join(workDir, "index.download.json");
      await rm(path, { force: true }); await drive.download(id, path);
      return parseManifest(await readFile(path, "utf8"));
    },
    async save(m) {
      await mkdir(workDir, { recursive: true });
      const path = join(workDir, "index.json"), back = join(workDir, "index.back.json");
      await writeFile(path, JSON.stringify(m, null, 1));
      if (id === undefined) id = await drive.find(MANIFEST_NAME);
      if (id) await drive.update(id, path); else id = await drive.upload(MANIFEST_NAME, path);
      await rm(back, { force: true }); await drive.download(id, back);
      if (await sha256File(back) !== await sha256File(path)) throw new Error("The raw-history index did not read back from Google Drive as written");
    },
  };
}

async function zipFiles(zipPath: string, entries: Array<[path: string, name: string]>): Promise<void> {
  await rm(zipPath, { force: true });
  const zip = new ZipFile(), out = createWriteStream(zipPath, { flags: "wx" });
  for (const [path, name] of entries) zip.addFile(path, name);
  zip.end(); zip.outputStream.pipe(out); await once(out, "close");
}
/** A verified local copy of an indexed file: the cached one when its fingerprint matches, otherwise downloaded again and checked. */
export async function rawZip(entry: RawFile, cacheDir: string, drive: Pick<OwnerDrive, "download"> | null): Promise<string> {
  const path = join(cacheDir, entry.fileName);
  try { if (await sha256File(path) === entry.zipSha256) return path; } catch { /* not cached */ }
  if (!drive || entry.fileId === "local") throw new Error(`${entry.fileName} is not available here`);
  await mkdir(cacheDir, { recursive: true }); await rm(path, { force: true });
  await drive.download(entry.fileId, path);
  if (await sha256File(path) !== entry.zipSha256) { await rm(path, { force: true }); throw new Error(`${entry.fileName} fingerprint mismatch; no substitute used`); }
  return path;
}
export interface Activity { ticker: string; month: string; bars: number; first: string; last: string }
/** Which stocks have at least one daily bar in each month of a yearly file. */
export async function readActivity(zipPath: string): Promise<Activity[]> {
  const scratch = `${zipPath}.activity`;
  await rm(scratch, { force: true });
  try {
    await extractCsv(zipPath, scratch, ACTIVITY_ENTRY);
    return (await readFile(scratch, "utf8")).split("\n").slice(1).filter(Boolean).map((line) => { const p = line.split(","); return { ticker: p[0]!, month: p[1]!, bars: Number(p[2]), first: p[3]!, last: p[4]! }; });
  } finally { await rm(scratch, { force: true }); }
}

export interface RawDailyClient { getDailyBars(tickers: string[], start: string, endExclusive: string, onInvalid?: (ticker: string) => void, feed?: PriceFeed): Promise<DailyBar[]> }
export interface RawDailyBuild {
  zipPath: string; fileName: string; csvName: string; csvSha256: string; zipSha256: string; zipBytes: number; rows: number; stocks: number; firstDate: string; lastDate: string;
  missingSessions: string[]; stocksRequested: number; stocksWithoutBars: number; rejected: number; refusedSymbols: number;
}
/**
 * One year of unadjusted daily bars for every requestable stock, from one feed, as a ticker- and date-sorted CSV plus a small
 * list of which stocks traded in which month. No qualification rule is applied. A request that fails stops the build, so a
 * finished file never hides a collection failure: a stock absent from it is one the provider answered for with no bar.
 */
export async function buildRawDaily(o: { client: RawDailyClient; feed: PriceFeed; year: string; sessions: string[]; tickers: string[]; dir: string; concurrency?: number; batchSize?: number }): Promise<RawDailyBuild> {
  const sessions = [...new Set(o.sessions)].sort(), wanted = new Set(sessions), start = sessions[0], end = sessions.at(-1);
  if (!start || !end) throw new Error(`No trading sessions to collect for ${o.year}`);
  const tickers = [...new Set(o.tickers)].filter((t) => REQUESTABLE.test(t)).sort();
  await rm(o.dir, { recursive: true, force: true }); await mkdir(o.dir, { recursive: true });
  const csvName = `astr-daily-raw-${o.feed}-${o.year}.csv`, csvPath = join(o.dir, csvName), activityPath = join(o.dir, ACTIVITY_ENTRY);
  const perSession = new Map<string, number>(), activity: string[] = [], refused: string[] = [];
  let rows = 0, stocks = 0, first = "9999-99-99", last = "", rejected = 0;
  // The provider refuses a whole request when it dislikes one symbol; the request is halved until that symbol is alone, then set aside.
  const fetchBatch = async (batch: string[]): Promise<DailyBar[]> => {
    try { return await o.client.getDailyBars(batch, start, addUtcDays(end, 1), () => { rejected++; }, o.feed); }
    catch (error) {
      if (!/invalid symbol/i.test(error instanceof Error ? error.message : "")) throw error;
      if (batch.length === 1) { refused.push(batch[0]!); return []; }
      const half = Math.ceil(batch.length / 2);
      return [...await fetchBatch(batch.slice(0, half)), ...await fetchBatch(batch.slice(half))];
    }
  };
  const one = async (batch: string[]): Promise<string> => {
    const kept = new Map<string, DailyBar[]>();
    for (const bar of await fetchBatch(batch)) {
      if (!wanted.has(bar.bar_date)) continue;
      try { validateBar(bar); } catch { rejected++; continue; }
      const list = kept.get(bar.ticker); if (list) list.push(bar); else kept.set(bar.ticker, [bar]);
    }
    let text = "";
    for (const ticker of [...kept.keys()].sort()) {
      const months = new Map<string, { n: number; first: string; last: string }>();
      for (const b of kept.get(ticker)!.sort((x, y) => x.bar_date < y.bar_date ? -1 : 1)) {
        text += `${b.ticker},${b.bar_date},${b.open},${b.high},${b.low},${b.close},${b.volume}\n`;
        rows++; perSession.set(b.bar_date, (perSession.get(b.bar_date) ?? 0) + 1);
        if (b.bar_date < first) first = b.bar_date;
        if (b.bar_date > last) last = b.bar_date;
        const m = months.get(b.bar_date.slice(0, 7));
        if (m) { m.n++; m.last = b.bar_date; } else months.set(b.bar_date.slice(0, 7), { n: 1, first: b.bar_date, last: b.bar_date });
      }
      stocks++;
      for (const [month, m] of months) activity.push(`${ticker},${month},${m.n},${m.first},${m.last}\n`);
    }
    return text;
  };
  // Stocks are fetched in sorted groups and written in that order, so the same bars always produce the same file.
  const csvSha256 = await writeLines(csvPath, BAR_HEADER, (async function* () {
    for (const group of chunks(chunks(tickers, o.batchSize ?? 100), o.concurrency ?? 4)) for (const text of await Promise.all(group.map(one))) yield text;
  })());
  await writeFile(activityPath, `${ACTIVITY_HEADER}\n${activity.join("")}`);
  const fileName = `astr-daily-raw-${o.feed}-${o.year}-${rows ? `${first}_${last}` : "empty"}-${csvSha256.slice(0, 12)}.zip`, zipPath = join(o.dir, fileName);
  await zipFiles(zipPath, [[csvPath, csvName], [activityPath, ACTIVITY_ENTRY]]);
  await rm(csvPath, { force: true }); await rm(activityPath, { force: true });
  return { zipPath, fileName, csvName, csvSha256, zipSha256: await sha256File(zipPath), zipBytes: (await stat(zipPath)).size, rows, stocks, firstDate: first, lastDate: last,
    missingSessions: sessions.filter((s) => !perSession.has(s)), stocksRequested: tickers.length, stocksWithoutBars: tickers.length - stocks - refused.length, rejected, refusedSymbols: refused.length };
}
/** The CSV inside a ZIP must carry the expected fingerprint. */
export async function checkCsv(zipPath: string, csvName: string, csvSha256: string): Promise<void> {
  const scratch = `${zipPath}.check`;
  await rm(scratch, { force: true });
  try { await extractCsv(zipPath, scratch, csvName); if (await sha256File(scratch) !== csvSha256) throw new Error("Raw daily file contents do not match what was built"); }
  finally { await rm(scratch, { force: true }); }
}

export type Drive = Pick<OwnerDrive, "find" | "upload" | "download" | "freeBytes">;
/** Uploads a built file (or finds the identical one from an interrupted run), downloads it again and checks it before it counts. */
export async function storeVerified(drive: Drive, zipPath: string, fileName: string, zipSha256: string, check: (path: string) => Promise<void>): Promise<{ fileId: string; zipSha256: string; reused: boolean }> {
  const found = await drive.find(fileName), fileId = found ?? await drive.upload(fileName, zipPath), back = `${zipPath}.back`;
  await rm(back, { force: true });
  try {
    await drive.download(fileId, back);
    const sha = await sha256File(back);
    if (!found && sha !== zipSha256) throw new Error("The uploaded file did not read back from Google Drive as written");
    await check(back);
    return { fileId, zipSha256: sha, reused: Boolean(found) };
  } finally { await rm(back, { force: true }); }
}

export interface RawRunOptions {
  client: RawDailyClient & { getCorporateActions(start: string, end: string): Promise<CorporateAction[]> };
  manifest: ManifestStore;
  /** Null: files are built, checked and kept locally only. */
  drive: Drive | null; write: boolean;
  /** Each feed with the first date it is collected from. */
  feeds: Array<{ feed: PriceFeed; start: string }>;
  /** Every completed trading session from the earliest start to the latest completed session, from the exchange calendar. */
  sessions: string[]; assets: AlpacaAsset[]; cacheDir: string;
  /** Only these years are built (measurement runs); the reference files are then left alone. */
  years?: string[]; deadline?: number; minFreeBytes?: number; concurrency?: number; log?: (line: string) => void;
}
export interface RawFileReport {
  key: string; action: "saved" | "reused" | "would-save" | "current" | "empty"; rows: number; stocks: number; megabytes: number; firstDate: string; lastDate: string;
  sessionsExpected: number; missingSessions: string[]; stocksRequested: number; stocksWithoutBars: number; rejected: number; refusedSymbols: number;
}
export interface RawRunReport {
  files: RawFileReport[]; failed: Array<{ key: string; reason: string }>; remaining: number; stopped: string | null;
  reference: { action: "saved" | "would-save" | "current" | "waiting"; corporateActions: Record<string, number>; symbols: number; requestable: number; megabytes: number };
}
/**
 * Builds the raw-price history: one verified Drive file per feed and year, then the corporate-action and stock-list files. A year
 * is finished only when its file was uploaded, read back and matched, and was then written into the index; finished years are
 * skipped, so an interrupted run continues with the first unfinished one. The current year is rebuilt as a new file once a later
 * session has completed. Nothing is stored in the database and no existing file is changed or removed.
 */
export async function runRawHistory(o: RawRunOptions): Promise<RawRunReport> {
  const live = o.write && o.drive !== null, log = o.log ?? (() => {}), manifest = await o.manifest.load();
  const sessions = [...new Set(o.sessions)].sort(), latest = sessions.at(-1);
  if (!latest) throw new Error("No completed trading session to collect");
  const tickers = [...new Set(o.assets.map((a) => a.symbol))];
  const report: RawRunReport = { files: [], failed: [], remaining: 0, stopped: null, reference: { action: "waiting", corporateActions: {}, symbols: 0, requestable: 0, megabytes: 0 } };
  await mkdir(o.cacheDir, { recursive: true });
  const work: Array<{ key: string; feed: PriceFeed; year: string; expected: string[] }> = [];
  for (const { feed, start } of o.feeds) {
    const byYear = new Map<string, string[]>();
    for (const s of sessions) if (s >= start) byYear.set(s.slice(0, 4), [...(byYear.get(s.slice(0, 4)) ?? []), s]);
    for (const [year, expected] of byYear) if (!o.years || o.years.includes(year)) work.push({ key: `${feed}-${year}`, feed, year, expected });
  }
  const megabytes = (bytes: number) => Math.round(bytes / 1e5) / 10;
  const current = (w: (typeof work)[number]) => { const e = manifest.daily[w.key]; return e && e.rangeStart === w.expected[0] && e.rangeEnd === w.expected.at(-1) ? e : null; };
  report.remaining = work.filter((w) => !current(w)).length;
  let failuresInARow = 0;
  for (const w of work) {
    const done = current(w);
    if (done) { report.files.push({ key: w.key, action: "current", rows: done.rows, stocks: done.stocks, megabytes: megabytes(done.zipBytes), firstDate: done.firstDate, lastDate: done.lastDate, sessionsExpected: done.sessionsExpected,
      missingSessions: done.missingSessions, stocksRequested: done.stocksRequested, stocksWithoutBars: done.stocksWithoutBars, rejected: 0, refusedSymbols: 0 }); continue; }
    if (o.deadline && Date.now() >= o.deadline) { report.stopped = "Time limit reached; the next run continues from here"; break; }
    if (live) { const free = await o.drive!.freeBytes(); if (free !== null && free < (o.minFreeBytes ?? 1e9)) { report.stopped = `Google Drive has only ${Math.round(free / 1e6)} MB free; nothing more was uploaded`; break; } }
    try {
      const built = await buildRawDaily({ client: o.client, feed: w.feed, year: w.year, sessions: w.expected, tickers, dir: join(o.cacheDir, `build-${w.key}`), ...(o.concurrency ? { concurrency: o.concurrency } : {}) });
      const summary = { key: w.key, rows: built.rows, stocks: built.stocks, megabytes: megabytes(built.zipBytes), firstDate: built.firstDate, lastDate: built.lastDate, sessionsExpected: w.expected.length,
        missingSessions: built.missingSessions, stocksRequested: built.stocksRequested, stocksWithoutBars: built.stocksWithoutBars, rejected: built.rejected, refusedSymbols: built.refusedSymbols };
      if (!built.rows) { report.files.push({ ...summary, action: "empty" }); report.remaining--; failuresInARow = 0; await rm(join(o.cacheDir, `build-${w.key}`), { recursive: true, force: true }); continue; }
      const saved = live ? await storeVerified(o.drive!, built.zipPath, built.fileName, built.zipSha256, (path) => checkCsv(path, built.csvName, built.csvSha256)) : { fileId: "local", zipSha256: built.zipSha256, reused: false };
      // The checked copy is kept for this run, so the stock list and the fifteen-minute step need no second download.
      const kept = join(o.cacheDir, built.fileName);
      await rm(kept, { force: true });
      if (saved.zipSha256 === built.zipSha256) await rename(built.zipPath, kept);
      await rm(join(o.cacheDir, `build-${w.key}`), { recursive: true, force: true });
      const old = manifest.daily[w.key];
      if (old && old.fileId !== saved.fileId && old.fileId !== "local") manifest.retired.push({ fileName: old.fileName, fileId: old.fileId, retiredAt: new Date().toISOString() });
      manifest.daily[w.key] = { fileId: saved.fileId, fileName: built.fileName, zipSha256: saved.zipSha256, zipBytes: built.zipBytes, verifiedAt: new Date().toISOString(), feed: w.feed, year: w.year, csvName: built.csvName,
        csvSha256: built.csvSha256, rows: built.rows, stocks: built.stocks, firstDate: built.firstDate, lastDate: built.lastDate, rangeStart: w.expected[0]!, rangeEnd: w.expected.at(-1)!, sessionsExpected: w.expected.length,
        missingSessions: built.missingSessions, stocksRequested: built.stocksRequested, stocksWithoutBars: built.stocksWithoutBars };
      await o.manifest.save(manifest);
      report.files.push({ ...summary, action: live ? (saved.reused ? "reused" : "saved") : "would-save" });
      report.remaining--; failuresInARow = 0;
      log(`${w.key}: ${built.rows} daily bars for ${built.stocks} stocks ${live ? "uploaded and verified" : "built and checked"}`);
    } catch (error) {
      report.failed.push({ key: w.key, reason: (error instanceof Error ? error.message : "unknown error").slice(0, 200) });
      if (++failuresInARow >= 2) { report.stopped = "Two files in a row failed; stopped so the cause can be checked"; break; }
    }
  }
  // Reference files follow the prices: splits, dividends and symbol changes, then the stock list with each stock's first and last bar.
  if (o.years || report.remaining || report.stopped) return report;
  const start = o.feeds.map((f) => f.start).sort()[0]!;
  const fresh = manifest.corporateActions?.start === start && manifest.corporateActions.end === latest && manifest.universe?.asOf === latest;
  if (fresh) { report.reference = { action: "current", corporateActions: manifest.corporateActions!.counts, symbols: manifest.universe!.symbols, requestable: tickers.filter((t) => REQUESTABLE.test(t)).length, megabytes: megabytes(manifest.corporateActions!.zipBytes + manifest.universe!.zipBytes) }; return report; }
  try {
    const dir = join(o.cacheDir, "build-reference");
    await rm(dir, { recursive: true, force: true }); await mkdir(dir, { recursive: true });
    const actions = await buildCorporateActions({ client: o.client, start, end: latest, dir });
    const spans = new Map<string, Record<string, { first: string; last: string }>>();
    for (const entry of Object.values(manifest.daily)) for (const a of await readActivity(await rawZip(entry, o.cacheDir, live ? o.drive : null))) {
      const all = spans.get(a.ticker) ?? {}, span = all[entry.feed];
      all[entry.feed] = { first: span && span.first < a.first ? span.first : a.first, last: span && span.last > a.last ? span.last : a.last };
      spans.set(a.ticker, all);
    }
    const universe = await buildUniverse({ assets: o.assets, renames: actions.renames, spans, asOf: latest, dir });
    const stamp = new Date().toISOString(), none = async () => {};
    const a = live ? await storeVerified(o.drive!, actions.zipPath, actions.fileName, actions.zipSha256, none) : { fileId: "local", zipSha256: actions.zipSha256 };
    const u = live ? await storeVerified(o.drive!, universe.zipPath, universe.fileName, universe.zipSha256, none) : { fileId: "local", zipSha256: universe.zipSha256 };
    for (const old of [manifest.corporateActions, manifest.universe]) if (old && old.fileId !== "local" && old.fileId !== a.fileId && old.fileId !== u.fileId) manifest.retired.push({ fileName: old.fileName, fileId: old.fileId, retiredAt: stamp });
    manifest.corporateActions = { fileId: a.fileId, fileName: actions.fileName, zipSha256: a.zipSha256, zipBytes: actions.zipBytes, verifiedAt: stamp, start, end: latest, counts: actions.counts };
    manifest.universe = { fileId: u.fileId, fileName: universe.fileName, zipSha256: u.zipSha256, zipBytes: universe.zipBytes, verifiedAt: stamp, asOf: latest, symbols: universe.symbols };
    await o.manifest.save(manifest);
    report.reference = { action: live ? "saved" : "would-save", corporateActions: actions.counts, symbols: universe.symbols, requestable: universe.requestable, megabytes: megabytes(actions.zipBytes + universe.zipBytes) };
    await rm(dir, { recursive: true, force: true });
  } catch (error) { report.failed.push({ key: "corporate actions and stock list", reason: (error instanceof Error ? error.message : "unknown error").slice(0, 200) }); }
  return report;
}

const sortedJson = (value: Record<string, unknown>) => JSON.stringify(Object.fromEntries(Object.entries(value).sort(([a], [b]) => a < b ? -1 : 1)));
const text = (value: unknown) => typeof value === "string" ? value : "";
/** Every split, dividend, merger, spin-off and symbol change the provider records, one line each, exactly as given and in a fixed order. */
export async function buildCorporateActions(o: { client: { getCorporateActions(start: string, end: string): Promise<CorporateAction[]> }; start: string; end: string; dir: string }) {
  const seen = new Map<string, CorporateAction>();
  for (let year = Number(o.start.slice(0, 4)); year <= Number(o.end.slice(0, 4)); year++) {
    const from = `${year}-01-01` < o.start ? o.start : `${year}-01-01`, to = `${year}-12-31` > o.end ? o.end : `${year}-12-31`;
    for (const action of await o.client.getCorporateActions(from, to)) seen.set(`${action.type}|${text(action.record["id"]) || sortedJson(action.record)}`, action);
  }
  const date = (a: CorporateAction) => text(a.record["ex_date"]) || text(a.record["effective_date"]) || text(a.record["process_date"]);
  const rows = [...seen.entries()].sort(([ka, a], [kb, b]) => a.type < b.type ? -1 : a.type > b.type ? 1 : date(a) < date(b) ? -1 : date(a) > date(b) ? 1 : ka < kb ? -1 : 1).map(([, a]) => a);
  const counts: Record<string, number> = {};
  for (const a of rows) counts[a.type] = (counts[a.type] ?? 0) + 1;
  const path = join(o.dir, ACTIONS_ENTRY);
  await writeFile(path, rows.map((a) => `${sortedJson({ type: a.type, ...a.record })}\n`).join(""));
  const fileName = `astr-corporate-actions-${o.start}_${o.end}-${(await sha256File(path)).slice(0, 12)}.zip`, zipPath = join(o.dir, fileName);
  await zipFiles(zipPath, [[path, ACTIONS_ENTRY]]);
  const renames = rows.filter((a) => a.type === "name_changes" && text(a.record["old_symbol"]) && text(a.record["new_symbol"]) && a.record["old_symbol"] !== a.record["new_symbol"])
    .map((a) => ({ from: text(a.record["old_symbol"]), to: text(a.record["new_symbol"]), date: text(a.record["process_date"]) }));
  return { zipPath, fileName, zipSha256: await sha256File(zipPath), zipBytes: (await stat(zipPath)).size, counts, renames };
}

/** The provider gives no security type, so it is read from the security's name. It is a label for sorting, not a verified classification. */
export function inferSecurityType(name: string): string {
  const n = ` ${name} `;
  if (/\b(ETF|ETN|ETFs)\b|exchange[- ]traded|\b(iShares|SPDR|ProShares|Direxion|Invesco QQQ|Vanguard)\b/i.test(n)) return "fund";
  if (/\bwarrants?\b|\bWTS?\b/i.test(n)) return "warrant";
  if (/\brights?\b|\bRTS?\b/i.test(n)) return "right";
  if (/\bunits?\b|\bUTS?\b/i.test(n)) return "unit";
  if (/\bpreferred\b|\bpfd\b|\bdepositary shares?\b.*\bpref/i.test(n)) return "preferred";
  if (/american depositary|\bADRs?\b|\bADS\b/i.test(n)) return "depositary_receipt";
  if (/\bnotes?\b|\bdebentures?\b|\bbonds?\b/i.test(n)) return "debt";
  return "common_or_other";
}
const cell = (value: string) => /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""').replace(/[\n\r]+/g, " ")}"` : value;
/**
 * Every US equity the provider lists, trading today or not, with what is actually known about it. The provider publishes no
 * listing or delisting dates, so the first and last raw daily bar on each feed stand in for them and are named as such.
 */
export async function buildUniverse(o: { assets: AlpacaAsset[]; renames: Array<{ from: string; to: string; date: string }>; spans: Map<string, Record<string, { first: string; last: string }>>; asOf: string; dir: string }) {
  const from = new Map<string, string[]>(), to = new Map<string, string[]>();
  for (const r of o.renames) { from.set(r.to, [...(from.get(r.to) ?? []), `${r.from}@${r.date}`]); to.set(r.from, [...(to.get(r.from) ?? []), `${r.to}@${r.date}`]); }
  const rows = [...o.assets].sort((a, b) => a.symbol < b.symbol ? -1 : a.symbol > b.symbol ? 1 : a.status < b.status ? -1 : a.status > b.status ? 1 : a.id < b.id ? -1 : 1);
  const requestable = new Set(rows.map((a) => a.symbol).filter((t) => REQUESTABLE.test(t))).size;
  const lines = rows.map((a) => {
    const ok = REQUESTABLE.test(a.symbol), span = o.spans.get(a.symbol) ?? {};
    return [a.symbol, a.name, a.exchange, a.status, String(a.tradable), inferSecurityType(a.name), String(ok), span["iex"]?.first ?? "", span["iex"]?.last ?? "", span["sip"]?.first ?? "", span["sip"]?.last ?? "",
      (from.get(a.symbol) ?? []).join("|"), (to.get(a.symbol) ?? []).join("|"), a.id].map(cell).join(",");
  });
  const path = join(o.dir, UNIVERSE_ENTRY);
  await writeFile(path, `${UNIVERSE_HEADER}\n${lines.join("\n")}\n`);
  const fileName = `astr-universe-${o.asOf}-${(await sha256File(path)).slice(0, 12)}.zip`, zipPath = join(o.dir, fileName);
  await zipFiles(zipPath, [[path, UNIVERSE_ENTRY]]);
  return { zipPath, fileName, zipSha256: await sha256File(zipPath), zipBytes: (await stat(zipPath)).size, symbols: rows.length, requestable };
}
