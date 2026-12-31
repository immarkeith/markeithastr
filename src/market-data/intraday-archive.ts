import { createHash } from "node:crypto";
import { once } from "node:events";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { ZipFile } from "yazl";
import { extractCsv, sha256File } from "./archive-client.js";
import { addUtcDays, easternDate, easternDateTimeToUtc } from "./calendar.js";
import { WORKING_WINDOW_DAYS } from "./intraday.js";
import type { IntradayBar } from "./types.js";
import type { CleanupDecision } from "./weekend-gate.js";

export const INTRADAY_HEADER = "ticker,bar_time,open,high,low,close,volume";
export const QUALIFICATION_HEADER = "session_date,ticker,qualified_at,reasons";
export const BARS_ENTRY = "bars.csv", QUALIFICATIONS_ENTRY = "qualifications.csv";
export interface Qualification { session_date: string; ticker: string; qualified_at: string; reasons: string[] }
export type ArchiveStatus = "verified" | "pruned" | "superseded";
/** One immutable Drive file. A month is the set of its files; a file is never edited after it is verified. */
export interface ArchiveRecord {
  id: string; month: string; first_session: string; last_session: string; sessions: Record<string, number>;
  drive_file_id: string; file_name: string; zip_sha256: string; csv_sha256: string; row_count: number; ticker_count: number;
  first_bar_time: string; last_bar_time: string; qualification_count: number; status: ArchiveStatus; verified_at: string; pruned_at: string | null;
}
export interface DriveStore {
  /** File ID of an archive with exactly this name, or null. */
  find(name: string): Promise<string | null>;
  upload(name: string, path: string): Promise<string>;
  download(id: string, to: string): Promise<void>;
}
export interface IntradayArchiveStore {
  /** Stored fifteen-minute bars per Eastern trading date. */
  sessionCounts(): Promise<Map<string, number>>;
  /** Every stored bar of one trading date, ordered by ticker then time. */
  readSession(session: string): Promise<IntradayBar[]>;
  readQualifications(first: string, last: string): Promise<Qualification[]>;
  archives(): Promise<ArchiveRecord[]>;
  saveArchive(record: ArchiveRecord): Promise<void>;
  setStatus(id: string, status: ArchiveStatus, prunedAt: string | null): Promise<void>;
  deleteSession(session: string): Promise<number>;
  deleteQualifications(first: string, last: string): Promise<number>;
}
export interface Contents { rows: number; tickers: number; first: string; last: string; sessions: Record<string, number> }

const DAY_MS = 86_400_000;
export const intradayCsvLine = (b: IntradayBar) => `${b.ticker},${new Date(b.bar_time).toISOString()},${b.open},${b.high},${b.low},${b.close},${b.volume}\n`;

/** Streams a fifteen-minute archive CSV. Any malformed line, invalid price or repeated key fails closed. */
export async function eachIntradayCsv(path: string, visit: (bar: IntradayBar) => void): Promise<void> {
  const input = createReadStream(path), lines = createInterface({ input, crlfDelay: Infinity });
  let n = 0;
  try {
    for await (const text of lines) {
      n++;
      if (n === 1) { if (text !== INTRADAY_HEADER) throw new Error("Archive CSV header is not the fifteen-minute layout"); continue; }
      if (!text) continue;
      const p = text.split(","), numbers = p.slice(2).map(Number);
      const [open = NaN, high = NaN, low = NaN, close = NaN, volume = NaN] = numbers;
      if (p.length !== 7 || !/^[A-Z][A-Z0-9.-]{0,14}$/.test(p[0]!) || new Date(p[1]!).toISOString() !== p[1] || !numbers.every(Number.isFinite) || Math.min(open, high, low, close) <= 0 || volume < 0) throw new Error(`Invalid archive CSV at line ${n}`);
      visit({ ticker: p[0]!, bar_time: p[1]!, open, high, low, close, volume });
    }
  } finally { lines.close(); input.destroy(); }
}
export async function inspectIntradayCsv(path: string): Promise<Contents> {
  const keys = new Set<string>(), tickers = new Set<string>(), sessions: Record<string, number> = {};
  let first = "", last = "";
  await eachIntradayCsv(path, (bar) => {
    const key = `${bar.ticker}|${bar.bar_time}`;
    if (keys.has(key)) throw new Error("Archive contains a duplicate bar");
    keys.add(key); tickers.add(bar.ticker);
    const session = easternDate(new Date(bar.bar_time));
    sessions[session] = (sessions[session] ?? 0) + 1;
    if (!first || bar.bar_time < first) first = bar.bar_time;
    if (bar.bar_time > last) last = bar.bar_time;
  });
  return { rows: keys.size, tickers: tickers.size, first, last, sessions };
}
const sameContents = (a: Contents, b: Contents) => a.rows === b.rows && a.tickers === b.tickers && a.first === b.first && a.last === b.last &&
  Object.keys(a.sessions).length === Object.keys(b.sessions).length && Object.entries(a.sessions).every(([s, n]) => b.sessions[s] === n);

export interface ArchivePlan { batches: Array<{ month: string; sessions: string[] }>; supersede: string[]; blocked: Array<{ id: string; reason: string }> }
/**
 * Which finished sessions still need a verified archive. A verified archive whose sessions gained bars since (a late recovery)
 * is rebuilt whole and replaced; one that now holds MORE than the database is never replaced or cleaned up, only reported.
 */
export function planArchive(counts: Map<string, number>, archives: ArchiveRecord[], today: string): ArchivePlan {
  const covered = new Set<string>(), supersede: string[] = [], blocked: ArchivePlan["blocked"] = [];
  for (const a of archives.filter((r) => r.status === "verified")) {
    const entries = Object.entries(a.sessions);
    if (entries.some(([s, n]) => (counts.get(s) ?? 0) < n)) {
      blocked.push({ id: a.id, reason: "The database holds fewer bars than this verified archive; nothing replaced or deleted" });
      for (const [s] of entries) covered.add(s);
    } else if (entries.some(([s, n]) => counts.get(s) !== n)) supersede.push(a.id);
    else for (const [s] of entries) covered.add(s);
  }
  const months = new Map<string, string[]>();
  for (const session of [...counts.keys()].sort()) {
    if (session >= today || covered.has(session) || !counts.get(session)) continue;
    months.set(session.slice(0, 7), [...(months.get(session.slice(0, 7)) ?? []), session]);
  }
  return { batches: [...months].map(([month, sessions]) => ({ month, sessions })), supersede, blocked };
}

interface Package { name: string; id: string; zipPath: string; zipSha: string; csvSha: string; contents: Contents; qualifications: number }
export async function writeLines(path: string, header: string, chunksOf: AsyncIterable<string>): Promise<string> {
  const out = createWriteStream(path, { flags: "wx" }), hash = createHash("sha256");
  const put = async (text: string) => { hash.update(text); if (!out.write(text)) await once(out, "drain"); };
  await put(`${header}\n`);
  for await (const text of chunksOf) if (text) await put(text);
  out.end(); await once(out, "finish");
  return hash.digest("hex");
}
/** Builds one month part from the database exactly as stored: original fifteen-minute bars plus that period's qualification times. */
async function buildPackage(store: IntradayArchiveStore, month: string, sessions: string[], dir: string): Promise<Package> {
  await mkdir(dir, { recursive: true });
  const csvPath = join(dir, BARS_ENTRY), qualPath = join(dir, QUALIFICATIONS_ENTRY), zipPath = join(dir, "archive.zip");
  const csvSha = await writeLines(csvPath, INTRADAY_HEADER, (async function* () { for (const s of sessions) yield (await store.readSession(s)).map(intradayCsvLine).join(""); })());
  const qualifications = await store.readQualifications(sessions[0]!, sessions.at(-1)!);
  await writeLines(qualPath, QUALIFICATION_HEADER, (async function* () { yield qualifications.map((q) => `${q.session_date},${q.ticker},${new Date(q.qualified_at).toISOString()},${q.reasons.join("|")}\n`).join(""); })());
  const contents = await inspectIntradayCsv(csvPath);
  const zip = new ZipFile(), out = createWriteStream(zipPath, { flags: "wx" });
  zip.addFile(csvPath, BARS_ENTRY); zip.addFile(qualPath, QUALIFICATIONS_ENTRY); zip.end();
  zip.outputStream.pipe(out); await once(out, "close");
  // The CSV fingerprint is in the name, so the same bars always map to the same file and changed bars to a new one.
  const id = `astr-15m-${month}-${sessions[0]}_${sessions.at(-1)}-${csvSha.slice(0, 12)}`;
  return { name: `${id}.zip`, id, zipPath, zipSha: await sha256File(zipPath), csvSha, contents, qualifications: qualifications.length };
}
/** Fingerprint, row count, stock count, date range and per-day counts of a ZIP must all match; returns the ZIP fingerprint. */
export async function verifyZip(zipPath: string, dir: string, expect: { zipSha?: string; csvSha: string; contents: Contents }): Promise<string> {
  const zipSha = await sha256File(zipPath);
  if (expect.zipSha && zipSha !== expect.zipSha) throw new Error("Archive ZIP fingerprint mismatch");
  const csv = join(dir, "check.csv");
  await rm(csv, { force: true });
  await extractCsv(zipPath, csv, BARS_ENTRY);
  if (await sha256File(csv) !== expect.csvSha) throw new Error("Archive CSV fingerprint mismatch");
  if (!sameContents(await inspectIntradayCsv(csv), expect.contents)) throw new Error("Archive rows, stocks or date range do not match the database");
  return zipSha;
}
const contentsOf = (a: ArchiveRecord): Contents => ({ rows: a.row_count, tickers: a.ticker_count, first: new Date(a.first_bar_time).toISOString(), last: new Date(a.last_bar_time).toISOString(), sessions: a.sessions });

export interface ArchiveOptions {
  store: IntradayArchiveStore;
  /** Null means Drive is not configured: packages are built and checked locally, nothing is uploaded, recorded or deleted. */
  drive: DriveStore | null; now: Date; workDir: string; write: boolean;
  /** From `cleanupGate`: rows are deleted only while every finished week has passed its Saturday audit. */
  cleanup: CleanupDecision;
}
export interface ArchiveReport {
  written: boolean; archived: Array<{ id: string; month: string; sessions: number; rows: number; stocks: number; qualifications: number; reused: boolean }>;
  wouldArchive: Array<{ id: string; month: string; sessions: number; rows: number; stocks: number }>;
  superseded: string[]; pruned: Array<{ id: string; rows: number; qualifications: number }>; blocked: Array<{ id: string; reason: string }>;
  windowStart: string;
  /** Why no cleanup was attempted, or null when it was allowed. Copies are made either way. */
  cleanupHeld: string | null;
}
/**
 * Saturday archive. Upload, download again, verify, record — and only then, for archives whose every session is older than the
 * 30-day working window and still matches the database row for row, delete those rows. Any mismatch blocks that archive's cleanup.
 */
export async function archiveIntraday(o: ArchiveOptions): Promise<ArchiveReport> {
  const { store, drive, now } = o, live = o.write && drive !== null, today = easternDate(now);
  const windowStart = new Date(now.getTime() - WORKING_WINDOW_DAYS * DAY_MS);
  const report: ArchiveReport = { written: live, archived: [], wouldArchive: [], superseded: [], pruned: [], blocked: [], windowStart: windowStart.toISOString(), cleanupHeld: o.cleanup.allowed ? null : o.cleanup.reason };
  await rm(o.workDir, { recursive: true, force: true }); await mkdir(o.workDir, { recursive: true });
  try {
    const counts = await store.sessionCounts(), existing = await store.archives();
    const plan = planArchive(counts, existing, today);
    report.blocked.push(...plan.blocked);
    let part = 0;
    for (const batch of plan.batches) {
      const dir = join(o.workDir, `part-${part++}`);
      const pkg = await buildPackage(store, batch.month, batch.sessions, dir);
      if (batch.sessions.some((s) => pkg.contents.sessions[s] !== counts.get(s)) || Object.keys(pkg.contents.sessions).length !== batch.sessions.length) throw new Error(`The database changed while ${batch.month} was being archived; nothing recorded or deleted`);
      const summary = { id: pkg.id, month: batch.month, sessions: batch.sessions.length, rows: pkg.contents.rows, stocks: pkg.contents.tickers };
      if (!live) { await verifyZip(pkg.zipPath, dir, { zipSha: pkg.zipSha, csvSha: pkg.csvSha, contents: pkg.contents }); report.wouldArchive.push(summary); continue; }
      const found = await drive.find(pkg.name), fileId = found ?? await drive.upload(pkg.name, pkg.zipPath);
      const back = join(dir, "downloaded.zip");
      await drive.download(fileId, back);
      const zipSha = await verifyZip(back, dir, { ...(found ? {} : { zipSha: pkg.zipSha }), csvSha: pkg.csvSha, contents: pkg.contents });
      await store.saveArchive({ id: pkg.id, month: batch.month, first_session: batch.sessions[0]!, last_session: batch.sessions.at(-1)!, sessions: pkg.contents.sessions,
        drive_file_id: fileId, file_name: pkg.name, zip_sha256: zipSha, csv_sha256: pkg.csvSha, row_count: pkg.contents.rows, ticker_count: pkg.contents.tickers,
        first_bar_time: pkg.contents.first, last_bar_time: pkg.contents.last, qualification_count: pkg.qualifications, status: "verified", verified_at: new Date().toISOString(), pruned_at: null });
      report.archived.push({ ...summary, qualifications: pkg.qualifications, reused: Boolean(found) });
      // An older file is retired only once every one of its sessions sits in the new verified file.
      for (const old of existing.filter((a) => plan.supersede.includes(a.id) && a.id !== pkg.id && Object.keys(a.sessions).every((s) => s in pkg.contents.sessions))) {
        await store.setStatus(old.id, "superseded", null); report.superseded.push(old.id);
      }
      await rm(dir, { recursive: true, force: true });
    }
    if (!live || !o.cleanup.allowed) return report;
    const fresh = await store.sessionCounts(), blocked = new Set(report.blocked.map((b) => b.id));
    for (const a of (await store.archives()).filter((r) => r.status === "verified" && !blocked.has(r.id))) {
      // The whole last trading date must be outside the working window, so the window is never shortened.
      if (easternDateTimeToUtc(addUtcDays(a.last_session, 1), "00:00").getTime() > windowStart.getTime()) continue;
      if (Object.entries(a.sessions).some(([s, n]) => fresh.get(s) !== n)) { report.blocked.push({ id: a.id, reason: "Database rows no longer match this archive; kept for the next archive run" }); continue; }
      const dir = join(o.workDir, `prune-${a.id}`), back = join(dir, "downloaded.zip");
      await mkdir(dir, { recursive: true });
      try { await drive.download(a.drive_file_id, back); await verifyZip(back, dir, { zipSha: a.zip_sha256, csvSha: a.csv_sha256, contents: contentsOf(a) }); }
      catch (error) { report.blocked.push({ id: a.id, reason: `Drive copy failed re-verification (${error instanceof Error ? error.message : "unknown"}); nothing deleted` }); continue; }
      finally { await rm(dir, { recursive: true, force: true }); }
      let rows = 0;
      for (const [session, expected] of Object.entries(a.sessions).sort()) {
        const deleted = await store.deleteSession(session);
        if (deleted !== expected) throw new Error(`Cleanup of ${session} removed ${deleted} bars but the verified archive holds ${expected}; stopped`);
        rows += deleted;
      }
      const stored = (await store.readQualifications(a.first_session, a.last_session)).length;
      const qualifications = stored === a.qualification_count ? await store.deleteQualifications(a.first_session, a.last_session) : 0;
      await store.setStatus(a.id, "pruned", new Date().toISOString());
      report.pruned.push({ id: a.id, rows, qualifications });
    }
    return report;
  } finally { await rm(o.workDir, { recursive: true, force: true }); }
}
