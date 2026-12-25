import { createHash, randomUUID } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, rename, rm } from "node:fs/promises";
import { join } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { open as openZip } from "yauzl";
import { eachBarCsv } from "./bar-csv.js";
import type { ArchiveSpec } from "./archive-registry.js";
import type { TickerRange } from "./types.js";

export interface VerifiedArchive { spec: ArchiveSpec; csvPath: string; ranges: TickerRange[]; source: "verified_cache" | "google_drive" }
export async function sha256File(path: string): Promise<string> {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk as Buffer);
  return hash.digest("hex");
}
function byteLimit(max: number): Transform {
  let bytes = 0;
  return new Transform({ transform(chunk: Buffer, _encoding, callback) {
    bytes += chunk.length; callback(bytes > max ? new Error("Archive exceeds safe byte limit") : null, chunk);
  } });
}
async function verifyCsv(path: string, spec: ArchiveSpec): Promise<TickerRange[]> {
  if (await sha256File(path) !== spec.csvSha256) throw new Error("Archive CSV fingerprint mismatch");
  const ranges = new Map<string, TickerRange>();
  let count = 0, first = "9999-99-99", last = "", priorTicker = "", priorDate = "";
  await eachBarCsv(path, (row) => {
    // Archive packages are sorted by ticker/date: duplicate keys and disorder fail closed.
    if (row.ticker < priorTicker || (row.ticker === priorTicker && row.bar_date <= priorDate)) throw new Error("Archive contains duplicate or unsorted keys");
    priorTicker = row.ticker; priorDate = row.bar_date;
    count++; first = first < row.bar_date ? first : row.bar_date; last = last > row.bar_date ? last : row.bar_date;
    const range = ranges.get(row.ticker);
    if (range) range.last_date = row.bar_date;
    else ranges.set(row.ticker, { ticker: row.ticker, first_date: row.bar_date, last_date: row.bar_date });
  });
  if (count !== spec.rowCount || ranges.size !== spec.tickerCount || first !== spec.firstDate || last !== spec.lastDate) throw new Error("Archive coverage does not match registration");
  return [...ranges.values()];
}
export async function extractCsv(zipPath: string, output: string, name: string): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    openZip(zipPath, { lazyEntries: true }, (error, zip) => {
      if (error || !zip) { reject(error ?? new Error("Unreadable ZIP")); return; }
      let found = false;
      zip.on("error", reject);
      zip.on("end", () => { if (!found) reject(new Error("Registered CSV is missing from ZIP")); else resolve(); });
      zip.on("entry", (entry) => {
        if (entry.fileName !== name) { zip.readEntry(); return; }
        if (found || entry.uncompressedSize > 512 * 1024 * 1024) { zip.close(); reject(new Error("Unsafe archive CSV entry")); return; }
        found = true;
        zip.openReadStream(entry, (streamError, stream) => {
          if (streamError || !stream) { zip.close(); reject(streamError ?? new Error("Cannot extract CSV")); return; }
          pipeline(stream, byteLimit(512 * 1024 * 1024), createWriteStream(output, { flags: "wx" }))
            .then(() => zip.readEntry(), (e: unknown) => { zip.close(); reject(e); });
        });
      });
      zip.readEntry();
    });
  });
}
/** Drive is the only cold historical source. Failed downloads never fall back to the broker/database. */
export async function retrieveArchive(spec: ArchiveSpec, options: { cacheDir?: string; refresh?: boolean; fetchImpl?: typeof fetch; /** Signed-in download for files that are not public, such as the ones ASTR writes itself. */ download?: (fileId: string, to: string) => Promise<void> } = {}): Promise<VerifiedArchive> {
  const dir = options.cacheDir ?? process.env["ASTR_CACHE_DIR"] ?? "/tmp/astr/cache/";
  await mkdir(dir, { recursive: true });
  const csvPath = join(dir, `${spec.id}-${spec.csvSha256}.csv`);
  if (!options.refresh) {
    try { return { spec, csvPath, ranges: await verifyCsv(csvPath, spec), source: "verified_cache" }; } catch { /* Missing/invalid cache: retrieve and verify again. */ }
  }
  const work = join(dir, `.download-${randomUUID()}`);
  await mkdir(work);
  try {
    const zipPath = join(work, "archive.zip"), extracted = join(work, "bars.csv");
    if (options.download) await options.download(spec.driveFileId, zipPath);
    else {
      const url = `https://drive.usercontent.google.com/download?id=${encodeURIComponent(spec.driveFileId)}&export=download&confirm=t`;
      const response = await (options.fetchImpl ?? fetch)(url, { signal: AbortSignal.timeout(120_000) });
      if (!response.ok || !response.body) throw new Error(`Google Drive retrieval failed (${response.status})`);
      await pipeline(Readable.fromWeb(response.body as import("node:stream/web").ReadableStream), byteLimit(128 * 1024 * 1024), createWriteStream(zipPath, { flags: "wx" }));
    }
    if (await sha256File(zipPath) !== spec.zipSha256) throw new Error("Google Drive ZIP fingerprint mismatch; no alternate history source used");
    await extractCsv(zipPath, extracted, spec.csvName);
    const ranges = await verifyCsv(extracted, spec);
    await rename(extracted, csvPath);
    return { spec, csvPath, ranges, source: "google_drive" };
  } finally { await rm(work, { recursive: true, force: true }); }
}
export async function retrieveArchives(specs: ArchiveSpec[], options: Parameters<typeof retrieveArchive>[1] = {}): Promise<VerifiedArchive[]> {
  const archives: VerifiedArchive[] = [];
  for (const spec of specs) archives.push(await retrieveArchive(spec, options));
  return archives;
}
