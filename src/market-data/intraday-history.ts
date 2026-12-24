import { mkdir, rename, rm } from "node:fs/promises";
import { join } from "node:path";
import { extractCsv, sha256File } from "./archive-client.js";
import { easternDate, easternDateTimeToUtc } from "./calendar.js";
import { toDailyBars, toHourlyBars } from "./intraday.js";
import { BARS_ENTRY, eachIntradayCsv, type ArchiveRecord, type DriveStore } from "./intraday-archive.js";
import type { IntradayBar } from "./types.js";

export type Detail = "15Min" | "1Hour" | "1Day";
/** Graph detail is independent of where the bars are stored: fifteen-minute for 90 days, hourly to one year, daily beyond. */
export const GRAPH_DETAIL_DAYS = 90, GRAPH_HOURLY_DAYS = 365;
const DAY_MS = 86_400_000, HOUR_MS = 3_600_000;

/** Builds the graph view from original fifteen-minute bars. Nothing here is stored; only whole hours and whole trading days are combined. */
export function graphBars(bars: IntradayBar[], now: Date): Array<IntradayBar & { detail: Detail }> {
  const detailCut = now.getTime() - GRAPH_DETAIL_DAYS * DAY_MS, hourlyCut = now.getTime() - GRAPH_HOURLY_DAYS * DAY_MS;
  const daily: IntradayBar[] = [], hourly: IntradayBar[] = [], detail: IntradayBar[] = [];
  for (const bar of bars) {
    const time = Date.parse(bar.bar_time);
    // 16:00 Eastern is the latest possible regular close, so the whole trading day is past the one-year line.
    if (easternDateTimeToUtc(easternDate(new Date(time)), "16:00").getTime() <= hourlyCut) daily.push(bar);
    else if ((Math.floor(time / HOUR_MS) + 1) * HOUR_MS <= detailCut) hourly.push(bar);
    else detail.push(bar);
  }
  const tag = (list: IntradayBar[], kind: Detail) => list.map((b) => ({ ...b, bar_time: new Date(b.bar_time).toISOString(), detail: kind }));
  return [...tag(toDailyBars(daily), "1Day"), ...tag(toHourlyBars(hourly), "1Hour"), ...tag(detail, "15Min")]
    .sort((a, b) => a.bar_time.localeCompare(b.bar_time) || a.ticker.localeCompare(b.ticker));
}

export interface IntradayHistorySource {
  archives(): Promise<ArchiveRecord[]>;
  /** Stored fifteen-minute bars with start <= bar_time < end. */
  readRange(start: string, end: string, tickers?: string[]): Promise<IntradayBar[]>;
}
export interface HistoryRequest { start: string; end: string; tickers?: string[]; source: IntradayHistorySource; drive: DriveStore | null; cacheDir?: string }
/** Downloads one month part once, verifies both fingerprints, and keeps the verified CSV in the cache. */
async function cachedCsv(a: ArchiveRecord, drive: DriveStore | null, dir: string): Promise<string> {
  const path = join(dir, `${a.id}.csv`);
  try { if (await sha256File(path) === a.csv_sha256) return path; } catch { /* not cached yet */ }
  if (!drive) throw new Error(`Bars for ${a.first_session} to ${a.last_session} are only in Google Drive, and Drive access is not configured`);
  const work = join(dir, `.fetch-${a.id}`);
  await rm(work, { recursive: true, force: true }); await mkdir(work, { recursive: true });
  try {
    const zip = join(work, "archive.zip"), csv = join(work, BARS_ENTRY);
    await drive.download(a.drive_file_id, zip);
    if (await sha256File(zip) !== a.zip_sha256) throw new Error(`Google Drive archive ${a.id} fingerprint mismatch; no substitute used`);
    await extractCsv(zip, csv, BARS_ENTRY);
    if (await sha256File(csv) !== a.csv_sha256) throw new Error(`Google Drive archive ${a.id} contents mismatch; no substitute used`);
    await rm(path, { force: true }); await rename(csv, path);
    return path;
  } finally { await rm(work, { recursive: true, force: true }); }
}
/**
 * One deduplicated set of original fifteen-minute bars for any range: recent sessions from the database, cleaned-up sessions from
 * only the month parts that overlap the range. Fails closed when a needed archive cannot be verified; absent bars are never invented.
 */
export async function loadIntradayHistory(r: HistoryRequest): Promise<{ bars: IntradayBar[]; fromArchive: number; fromDatabase: number; archivesUsed: string[] }> {
  if (!Number.isFinite(Date.parse(r.start)) || !Number.isFinite(Date.parse(r.end)) || r.start >= r.end) throw new Error("Invalid history range");
  const start = new Date(r.start).toISOString(), end = new Date(r.end).toISOString(), wanted = r.tickers ? new Set(r.tickers) : null;
  const dir = r.cacheDir ?? process.env["ASTR_CACHE_DIR"] ?? "/tmp/astr/cache/";
  await mkdir(dir, { recursive: true });
  const merged = new Map<string, IntradayBar>(), archivesUsed: string[] = [];
  let fromArchive = 0;
  // Verified-but-not-yet-cleaned archives are still fully in the database, so only cleaned-up ones are fetched.
  const needed = (await r.source.archives()).filter((a) => a.status === "pruned" && new Date(a.first_bar_time).toISOString() < end && new Date(a.last_bar_time).toISOString() >= start)
    .sort((a, b) => a.verified_at.localeCompare(b.verified_at));
  for (const a of needed) {
    await eachIntradayCsv(await cachedCsv(a, r.drive, dir), (bar) => {
      if (bar.bar_time < start || bar.bar_time >= end || (wanted && !wanted.has(bar.ticker))) return;
      merged.set(`${bar.ticker}|${bar.bar_time}`, bar); fromArchive++;
    });
    archivesUsed.push(a.id);
  }
  const database = await r.source.readRange(start, end, r.tickers);
  for (const bar of database) { const time = new Date(bar.bar_time).toISOString(); merged.set(`${bar.ticker}|${time}`, { ...bar, bar_time: time }); }
  const bars = [...merged.values()].sort((a, b) => a.bar_time.localeCompare(b.bar_time) || a.ticker.localeCompare(b.ticker));
  return { bars, fromArchive, fromDatabase: database.length, archivesUsed };
}
