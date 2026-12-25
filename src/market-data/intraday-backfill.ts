import { once } from "node:events";
import { createWriteStream } from "node:fs";
import { mkdir, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { ZipFile } from "yazl";
import { sha256File } from "./archive-client.js";
import { completedSessions, easternDate, easternDateTimeToUtc } from "./calendar.js";
import type { OwnerDrive } from "./drive-client.js";
import { chunks } from "./gaps.js";
import { DETAIL_MS } from "./intraday.js";
import { BARS_ENTRY, INTRADAY_HEADER, QUALIFICATIONS_ENTRY, QUALIFICATION_HEADER, inspectIntradayCsv, intradayCsvLine, verifyZip, writeLines, type ArchiveRecord } from "./intraday-archive.js";
import type { IntradayBar, IntradayTimeframe, MarketSession } from "./types.js";

/** Whole-market history files carry this prefix, so they are never confused with the weekly files built from the database. */
export const HISTORY_PREFIX = "astr-15m-history-";
export interface BackfillOptions {
  client: {
    getCalendar(start: string, end: string): Promise<MarketSession[]>;
    getIntradayBars(tickers: string[], timeframe: IntradayTimeframe, start: string, endExclusive: string, onInvalid?: (ticker: string) => void): Promise<IntradayBar[]>;
  };
  store: { archives(): Promise<ArchiveRecord[]>; saveArchive(record: ArchiveRecord): Promise<void> };
  /** Null: files are built and checked locally only. */
  drive: Pick<OwnerDrive, "find" | "upload" | "download" | "freeBytes"> | null;
  write: boolean; tickers: string[];
  /** Stocks to ask for in one month (those with a daily bar that month); without it the whole `tickers` list is asked every month. */
  tickersFor?: (month: string) => Promise<string[]>;
  /** First and last trading date (YYYY-MM-DD) to recover. */
  start: string; end: string; now: Date; workDir: string;
  /** Clock time (ms) after which no new month is started. */
  deadline?: number;
  /** A month is not started while Google Drive has less free space than this. */
  minFreeBytes?: number; maxMonths?: number; concurrency?: number; log?: (line: string) => void;
}
export interface BackfillMonth {
  month: string; sessions: number; rows: number; stocks: number; megabytes: number; action: "saved" | "reused" | "would-save" | "empty";
  stocksRequested: number;
  /** Trading sessions of the month for which the provider returned no bar at all: these need checking, unlike a quiet stock. */
  missingSessions: string[];
}
export interface BackfillReport {
  written: boolean; monthsInRange: number; alreadyDone: number; months: BackfillMonth[]; failed: Array<{ month: string; reason: string }>;
  /** Provider bars skipped because their prices were unusable. */
  rejectedBars: number; remaining: number; freeDriveMegabytes: number | null; stopped: string | null;
}

/**
 * Recovers original fifteen-minute bars for the whole stock list, one calendar month per Drive file, without storing them in the
 * database. A month is finished only when its file was uploaded, downloaded again and matched in fingerprint, row count, stock
 * count and per-day counts, and was then recorded in the archive index; finished months are skipped, so an interrupted run
 * continues with the first unfinished month. Files are recorded as Drive-only, which the weekly archive and its cleanup ignore.
 */
export async function backfillIntraday(o: BackfillOptions): Promise<BackfillReport> {
  const live = o.write && o.drive !== null, log = o.log ?? (() => {});
  const sessions = completedSessions(await o.client.getCalendar(o.start, o.end), o.now).filter((s) => s.date >= o.start && s.date <= o.end);
  const byMonth = new Map<string, MarketSession[]>();
  for (const s of sessions) byMonth.set(s.date.slice(0, 7), [...(byMonth.get(s.date.slice(0, 7)) ?? []), s]);
  const done = new Set((await o.store.archives()).filter((a) => a.id.startsWith(HISTORY_PREFIX) && a.status !== "superseded").map((a) => a.month));
  const pending = [...byMonth].filter(([month]) => !done.has(month)).sort(([a], [b]) => a.localeCompare(b));
  const tickers = [...new Set(o.tickers)].filter((t) => /^[A-Z][A-Z0-9.-]{0,14}$/.test(t)).sort();
  const report: BackfillReport = { written: live, monthsInRange: byMonth.size, alreadyDone: byMonth.size - pending.length, months: [], failed: [], rejectedBars: 0, remaining: pending.length, freeDriveMegabytes: null, stopped: null };
  await rm(o.workDir, { recursive: true, force: true }); await mkdir(o.workDir, { recursive: true });
  try {
    let started = 0, failuresInARow = 0;
    for (const [month, days] of pending) {
      if (o.deadline && Date.now() >= o.deadline) { report.stopped = "Time limit reached; the next run continues from here"; break; }
      if (o.maxMonths && started >= o.maxMonths) { report.stopped = `Stopped after ${o.maxMonths} month(s) as requested`; break; }
      if (live) {
        const free = await o.drive!.freeBytes();
        report.freeDriveMegabytes = free === null ? null : Math.round(free / 1e6);
        if (free !== null && free < (o.minFreeBytes ?? 1e9)) { report.stopped = `Google Drive has only ${report.freeDriveMegabytes} MB free; nothing more was uploaded`; break; }
      }
      started++;
      const dir = join(o.workDir, month);
      try {
        await mkdir(dir, { recursive: true });
        const windows = new Map(days.map((s) => [s.date, { open: easternDateTimeToUtc(s.date, s.open).getTime(), close: easternDateTimeToUtc(s.date, s.close).getTime() }]));
        const from = new Date(windows.get(days[0]!.date)!.open).toISOString(), to = new Date(windows.get(days.at(-1)!.date)!.close).toISOString();
        const list = o.tickersFor ? [...new Set(await o.tickersFor(month))].filter((t) => /^[A-Z][A-Z0-9.-]{0,14}$/.test(t)).sort() : tickers;
        const csvPath = join(dir, BARS_ENTRY), qualPath = join(dir, QUALIFICATIONS_ENTRY), zipPath = join(dir, "archive.zip");
        const fetchBatch = async (batch: string[]): Promise<string> => {
          const kept = new Map<string, IntradayBar>();
          for (const bar of await o.client.getIntradayBars(batch, "15Min", from, to, () => { report.rejectedBars++; })) {
            const time = Date.parse(bar.bar_time), market = windows.get(easternDate(new Date(time)));
            // Regular session only, whole fifteen-minute marks only, and no bar whose range contradicts its open or close.
            if (!market || time < market.open || time >= market.close || time % DETAIL_MS !== 0) continue;
            if (bar.low > Math.min(bar.open, bar.close) || bar.high < Math.max(bar.open, bar.close)) { report.rejectedBars++; continue; }
            kept.set(`${bar.ticker}|${time}`, { ...bar, bar_time: new Date(time).toISOString() });
          }
          return [...kept.values()].sort((a, b) => a.ticker < b.ticker ? -1 : a.ticker > b.ticker ? 1 : a.bar_time < b.bar_time ? -1 : 1).map(intradayCsvLine).join("");
        };
        // Stocks are fetched in sorted groups and written in that order, so the same bars always produce the same file.
        const csvSha = await writeLines(csvPath, INTRADAY_HEADER, (async function* () {
          for (const group of chunks(chunks(list, 100), o.concurrency ?? 3)) for (const text of await Promise.all(group.map(fetchBatch))) yield text;
        })());
        const contents = await inspectIntradayCsv(csvPath);
        if (!contents.rows) { report.months.push({ month, sessions: days.length, rows: 0, stocks: 0, megabytes: 0, action: "empty", stocksRequested: list.length, missingSessions: days.map((d) => d.date) }); failuresInARow = 0; continue; }
        await writeLines(qualPath, QUALIFICATION_HEADER, (async function* () { /* History has no qualification times. */ })());
        const zip = new ZipFile(), out = createWriteStream(zipPath, { flags: "wx" });
        zip.addFile(csvPath, BARS_ENTRY); zip.addFile(qualPath, QUALIFICATIONS_ENTRY); zip.end();
        zip.outputStream.pipe(out); await once(out, "close");
        const first = Object.keys(contents.sessions).sort()[0]!, last = Object.keys(contents.sessions).sort().at(-1)!;
        const id = `${HISTORY_PREFIX}${month}-${first}_${last}-${csvSha.slice(0, 12)}`, name = `${id}.zip`;
        const summary = { month, sessions: Object.keys(contents.sessions).length, rows: contents.rows, stocks: contents.tickers, megabytes: Math.round((await stat(zipPath)).size / 1e6),
          stocksRequested: list.length, missingSessions: days.map((d) => d.date).filter((d) => !contents.sessions[d]) };
        const localSha = await verifyZip(zipPath, dir, { csvSha, contents });
        if (!live) { report.months.push({ ...summary, action: "would-save" }); failuresInARow = 0; continue; }
        const found = await o.drive!.find(name), fileId = found ?? await o.drive!.upload(name, zipPath), back = join(dir, "downloaded.zip");
        await o.drive!.download(fileId, back);
        const zipSha = await verifyZip(back, dir, { ...(found ? {} : { zipSha: localSha }), csvSha, contents });
        const stamp = new Date().toISOString();
        await o.store.saveArchive({ id, month, first_session: first, last_session: last, sessions: contents.sessions, drive_file_id: fileId, file_name: name, zip_sha256: zipSha, csv_sha256: csvSha,
          row_count: contents.rows, ticker_count: contents.tickers, first_bar_time: contents.first, last_bar_time: contents.last, qualification_count: 0,
          // "pruned" is the index's word for "in Google Drive only": readers fetch it from Drive, the weekly archive never touches it.
          status: "pruned", verified_at: stamp, pruned_at: stamp });
        report.months.push({ ...summary, action: found ? "reused" : "saved" });
        report.remaining--; failuresInARow = 0;
        log(`${month}: ${contents.rows} bars for ${contents.tickers} stocks ${found ? "already in Drive, verified" : "uploaded and verified"}`);
      } catch (error) {
        report.failed.push({ month, reason: (error instanceof Error ? error.message : "unknown error").slice(0, 200) });
        if (++failuresInARow >= 2) { report.stopped = "Two months in a row failed; stopped so the cause can be checked"; break; }
      } finally { await rm(dir, { recursive: true, force: true }); }
    }
    return report;
  } finally { await rm(o.workDir, { recursive: true, force: true }); }
}
