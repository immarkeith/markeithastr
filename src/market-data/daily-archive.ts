import { createHash } from "node:crypto";
import { once } from "node:events";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { ZipFile } from "yazl";
import { extractCsv, sha256File } from "./archive-client.js";
import type { ArchiveSpec } from "./archive-registry.js";
import { BAR_HEADER, sameBar, validateBar } from "./bar-csv.js";
import { addUtcDays } from "./calendar.js";
import type { OwnerDrive } from "./drive-client.js";
import type { DailyBar } from "./types.js";

/** Daily bars dated up to here belong to the 2020–2026 file; later bars go to the rolling files that start on the next day. */
export const LEGACY_RANGE_END = "2026-12-31", LEGACY_ID = "daily-2020-2026-complete";
/** A rolling file is closed, and the next one started, once its ZIP reaches this size (the reader accepts up to 128 MB). */
export const SAFE_ZIP_BYTES = 90 * 1024 * 1024;
export interface DailyArchiveRecord {
  id: string; range_start: string; range_end: string | null; drive_file_id: string; file_name: string; csv_name: string;
  zip_sha256: string; csv_sha256: string; zip_bytes: number; row_count: number; ticker_count: number; first_date: string; last_date: string;
  /** Stored daily rows inside the range when the file was last verified; an unchanged count means nothing new to add. */
  database_rows: number; supersedes: string | null; status: "open" | "closed";
  /** True while every row of the file is also still stored, so the file can always be rebuilt from its seed plus the database. */
  rows_in_database: boolean; verified_at: string;
}
export interface DailyArchiveStore {
  records(): Promise<DailyArchiveRecord[]>;
  save(record: DailyArchiveRecord): Promise<void>;
  /** Stored daily rows with a date inside the range (an open end means no upper bound). */
  countBars(start: string, end: string | null): Promise<number>;
  readBars(start: string, end: string | null): Promise<DailyBar[]>;
}
export interface MergeResult { csvSha: string; rows: number; tickers: number; first: string; last: string; added: number; duplicates: number }

const order = (a: DailyBar, b: DailyBar) => a.ticker < b.ticker ? -1 : a.ticker > b.ticker ? 1 : a.bar_date < b.bar_date ? -1 : a.bar_date > b.bar_date ? 1 : 0;
const text = (b: DailyBar) => `${b.ticker},${b.bar_date},${b.open},${b.high},${b.low},${b.close},${b.volume}`;
/**
 * Merges an existing sorted archive CSV (or none) with newly stored bars into one sorted CSV. Existing lines are copied byte for
 * byte, so no existing record can change or disappear. A bar present on both sides is written once; if the two copies disagree,
 * the merge stops instead of choosing one. Every row is validated and the order checked on the way through.
 */
export async function mergeDailyCsv(seedPath: string | null, added: DailyBar[], outPath: string): Promise<MergeResult> {
  const fresh = added.map(validateBar).sort(order);
  for (let i = 1; i < fresh.length; i++) if (order(fresh[i - 1]!, fresh[i]!) === 0) throw new Error(`Duplicate stored bar: ${fresh[i]!.ticker} ${fresh[i]!.bar_date}`);
  const out = createWriteStream(outPath, { flags: "wx" }), hash = createHash("sha256");
  const result: MergeResult = { csvSha: "", rows: 0, tickers: 0, first: "9999-99-99", last: "", added: 0, duplicates: 0 };
  let buffer = "", lastTicker = "";
  const flush = async () => { if (!buffer) return; hash.update(buffer); if (!out.write(buffer)) await once(out, "drain"); buffer = ""; };
  const put = async (bar: DailyBar, line: string) => {
    result.rows++; if (bar.ticker !== lastTicker) { result.tickers++; lastTicker = bar.ticker; }
    if (bar.bar_date < result.first) result.first = bar.bar_date;
    if (bar.bar_date > result.last) result.last = bar.bar_date;
    buffer += `${line}\n`; if (buffer.length > 1 << 20) await flush();
  };
  buffer = `${BAR_HEADER}\n`;
  let next = 0, prior: DailyBar | null = null;
  try {
    if (seedPath) {
      const input = createReadStream(seedPath), lines = createInterface({ input, crlfDelay: Infinity });
      let n = 0;
      try {
        for await (const line of lines) {
          n++;
          if ((n === 1 && line === BAR_HEADER) || !line) continue;
          const p = line.split(",");
          if (p.length !== 7) throw new Error(`Invalid archive CSV at line ${n}`);
          const bar = validateBar({ ticker: p[0]!, bar_date: p[1]!, open: Number(p[2]), high: Number(p[3]), low: Number(p[4]), close: Number(p[5]), volume: Number(p[6]) });
          if (prior && order(prior, bar) >= 0) throw new Error("Existing archive contains duplicate or unsorted records");
          prior = bar;
          while (next < fresh.length && order(fresh[next]!, bar) < 0) { await put(fresh[next]!, text(fresh[next]!)); result.added++; next++; }
          if (next < fresh.length && order(fresh[next]!, bar) === 0) {
            if (!sameBar(fresh[next]!, bar)) throw new Error(`Conflicting prices for ${bar.ticker} ${bar.bar_date}: the archive and the database disagree; nothing uploaded`);
            result.duplicates++; next++;
          }
          await put(bar, line);
        }
      } finally { lines.close(); input.destroy(); }
    }
    for (; next < fresh.length; next++) { await put(fresh[next]!, text(fresh[next]!)); result.added++; }
    await flush();
  } finally { out.end(); await once(out, "close"); }
  result.csvSha = hash.digest("hex");
  return result;
}

export interface DailyArchiveOptions {
  store: DailyArchiveStore;
  /** Null: nothing is uploaded or recorded; files are only built and checked locally. */
  drive: OwnerDrive | null; write: boolean; workDir: string;
  /** The registered 2020–2026 archive and a way to fetch its verified CSV. The original Drive file is only ever read. */
  base: ArchiveSpec; baseCsv: () => Promise<string>;
  safeZipBytes?: number;
}
export interface DailyVolumeReport {
  id: string; fileName: string; action: "created" | "updated" | "unchanged" | "would-create" | "would-update";
  added: number; duplicatesPrevented: number; rows: number; stocks: number; firstDate: string; lastDate: string; megabytes: number; closed: boolean;
}
export interface DailyArchiveReport { written: boolean; volumes: DailyVolumeReport[]; errors: string[] }
interface Volume { id: string; start: string; end: string | null; fileName: string; csvName: string; supersedes: string | null; record: DailyArchiveRecord | null; rolling: boolean }

async function zipCsv(csvPath: string, csvName: string, zipPath: string): Promise<void> {
  const zip = new ZipFile(), out = createWriteStream(zipPath, { flags: "wx" });
  zip.addFile(csvPath, csvName); zip.end(); zip.outputStream.pipe(out); await once(out, "close");
}
/** A ZIP is good only if its own fingerprint and the fingerprint of the CSV inside it both match. */
async function verifyZip(zipPath: string, csvName: string, zipSha: string, csvSha: string, scratch: string): Promise<void> {
  if (await sha256File(zipPath) !== zipSha) throw new Error("Archive ZIP fingerprint mismatch");
  await rm(scratch, { force: true });
  try { await extractCsv(zipPath, scratch, csvName); if (await sha256File(scratch) !== csvSha) throw new Error("Archive CSV fingerprint mismatch"); }
  finally { await rm(scratch, { force: true }); }
}
/** The file being filled, or a new one starting the day after the last closed file. Never more than one open rolling file. */
function plan(records: DailyArchiveRecord[], base: ArchiveSpec): Volume[] {
  const legacy = records.find((r) => r.id === LEGACY_ID) ?? null, rolling = records.filter((r) => r.id !== LEGACY_ID).sort((a, b) => a.range_start.localeCompare(b.range_start));
  const volumes: Volume[] = [{ id: LEGACY_ID, start: "1900-01-01", end: LEGACY_RANGE_END, fileName: "astr_daily_bars_2020_2026_complete_updated.zip", csvName: base.csvName, supersedes: base.id, record: legacy, rolling: false }];
  const open = rolling.find((r) => r.status === "open"), lastClosed = rolling.filter((r) => r.status === "closed").at(-1);
  const start = open?.range_start ?? (lastClosed ? addUtcDays(lastClosed.last_date, 1) : addUtcDays(LEGACY_RANGE_END, 1));
  volumes.push({ id: `daily-from-${start}`, start, end: null, fileName: `astr_daily_bars_from_${start}.zip`, csvName: `astr_daily_bars_from_${start}.csv`, supersedes: null, record: open ?? null, rolling: true });
  return volumes;
}
/**
 * Saturday daily-bar backup. The original 2020–2026 Drive file is read, never written: its records plus every stored bar through
 * 2026-12-31 go into ASTR's own updated copy, and bars from 2027-01-01 go into a rolling file that is extended each week until it
 * reaches the safe size, when the next file starts. A file is recorded only after it was downloaded again and both fingerprints
 * matched; a failed check puts the previous version back. Nothing is deleted from the database here.
 */
export async function archiveDaily(o: DailyArchiveOptions): Promise<DailyArchiveReport> {
  const live = o.write && o.drive !== null, report: DailyArchiveReport = { written: live, volumes: [], errors: [] };
  await rm(o.workDir, { recursive: true, force: true }); await mkdir(o.workDir, { recursive: true });
  try {
    for (const v of plan(await o.store.records(), o.base)) {
      const dir = join(o.workDir, v.id);
      try {
        const stored = await o.store.countBars(v.start, v.end), r = v.record;
        if (!stored && !r) continue;
        const same = (action: DailyVolumeReport["action"]): DailyVolumeReport => ({ id: v.id, fileName: v.fileName, action, added: 0, duplicatesPrevented: 0, rows: r?.row_count ?? 0, stocks: r?.ticker_count ?? 0,
          firstDate: r?.first_date ?? "", lastDate: r?.last_date ?? "", megabytes: Math.round((r?.zip_bytes ?? 0) / 1e6), closed: r?.status === "closed" });
        if (r && stored === r.database_rows) { report.volumes.push(same("unchanged")); continue; }
        await mkdir(dir, { recursive: true });
        const csv = join(dir, v.csvName), zip = join(dir, "archive.zip"), previous = join(dir, "previous.zip"), scratch = join(dir, "check.csv");
        // While every archived row is still stored, the seed plus the database is the complete source. Otherwise the verified previous file is.
        let seed: string | null = v.rolling ? null : await o.baseCsv(), havePrevious = false;
        if (r && o.drive) try { await o.drive.download(r.drive_file_id, previous); await sha256File(previous) === r.zip_sha256 ? havePrevious = true : await rm(previous, { force: true }); } catch { await rm(previous, { force: true }); }
        if (r && !r.rows_in_database) {
          if (!havePrevious) throw new Error("The previous version of this file could not be verified and its rows are no longer stored; nothing changed");
          seed = join(dir, "previous.csv"); await extractCsv(previous, seed, v.csvName);
          if (await sha256File(seed) !== r.csv_sha256) throw new Error("The previous version of this file failed its fingerprint check; nothing changed");
        }
        const bars = await o.store.readBars(v.start, v.end), merged = await mergeDailyCsv(seed, bars, csv);
        if (r && merged.rows < r.row_count) throw new Error(`The rebuilt file would hold ${merged.rows} records but the verified one holds ${r.row_count}; nothing uploaded`);
        const unchangedContent = r ? merged.csvSha === r.csv_sha256 : merged.added === 0;
        if (unchangedContent) {
          if (r && live) await o.store.save({ ...r, database_rows: stored });
          report.volumes.push({ ...same("unchanged"), duplicatesPrevented: bars.length, rows: merged.rows, stocks: merged.tickers, firstDate: merged.first, lastDate: merged.last }); continue;
        }
        await zipCsv(csv, v.csvName, zip);
        const zipSha = await sha256File(zip), bytes = (await stat(zip)).size;
        await verifyZip(zip, v.csvName, zipSha, merged.csvSha, scratch);
        const closed = v.rolling && bytes >= (o.safeZipBytes ?? SAFE_ZIP_BYTES);
        const added = r ? merged.rows - r.row_count : merged.added;
        // Stored bars that were already in the file and so were not written a second time.
        const summary = { id: v.id, fileName: v.fileName, added, duplicatesPrevented: bars.length - added, rows: merged.rows, stocks: merged.tickers, firstDate: merged.first, lastDate: merged.last, megabytes: Math.round(bytes / 1e6), closed };
        if (!live || !o.drive) { report.volumes.push({ ...summary, action: r ? "would-update" : "would-create" }); continue; }
        const existing = r?.drive_file_id ?? await o.drive.find(v.fileName);
        const fileId = existing ?? await o.drive.upload(v.fileName, zip);
        if (existing) await o.drive.update(existing, zip);
        const back = join(dir, "downloaded.zip");
        try { await o.drive.download(fileId, back); await verifyZip(back, v.csvName, zipSha, merged.csvSha, scratch); }
        catch (error) {
          // The upload is not trusted. Put the last verified version back so the recorded fingerprints stay true.
          let restored = false;
          if (r && havePrevious) try { await o.drive.update(fileId, previous); await rm(back, { force: true }); await o.drive.download(fileId, back); restored = await sha256File(back) === r.zip_sha256; } catch { /* Reported below. */ }
          throw new Error(`Uploaded file failed verification (${error instanceof Error ? error.message : "unknown"}); ${restored ? "the previous verified version was restored" : r ? "the previous version could NOT be restored" : "it was not recorded"}`);
        }
        await o.store.save({ id: v.id, range_start: v.start, range_end: closed ? merged.last : v.end, drive_file_id: fileId, file_name: v.fileName, csv_name: v.csvName, zip_sha256: zipSha, csv_sha256: merged.csvSha, zip_bytes: bytes,
          row_count: merged.rows, ticker_count: merged.tickers, first_date: merged.first, last_date: merged.last, database_rows: stored, supersedes: v.supersedes, status: closed ? "closed" : "open",
          rows_in_database: r?.rows_in_database ?? true, verified_at: new Date().toISOString() });
        report.volumes.push({ ...summary, action: r ? "updated" : "created" });
      } catch (error) { report.errors.push(`${v.fileName}: ${error instanceof Error ? error.message : "unknown error"}`); }
      finally { await rm(dir, { recursive: true, force: true }); }
    }
    return report;
  } finally { await rm(o.workDir, { recursive: true, force: true }); }
}
