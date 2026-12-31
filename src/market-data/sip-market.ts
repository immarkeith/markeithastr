import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import type { AlpacaMarketDataClient } from "./alpaca.js";
import { easternDateTimeToUtc } from "./calendar.js";
import { chunks } from "./gaps.js";
import { DETAIL_MS } from "./intraday.js";
import type { IntradayBar, MarketSession } from "./types.js";

/**
 * The whole market's fifteen-minute bars from the consolidated tape (SIP), kept as small compressed files in private file storage
 * and never in the database: a full-market week there would add roughly 160 MB and pass the storage warning. SIP is the authoritative record
 * and IEX the provisional live one; they are kept in separate places and never combined.
 *   sip/<session>/part-<HHMM>.csv.gz   one interval, fetched once the free plan allows it (while the market is open)
 *   sip/<session>/final.csv.gz         the whole session, pulled again after the close
 *   sip/<session>/summary.json         counts and fingerprint; its presence means the final file was read back and matched
 */
export const SIP_BUCKET = "astr-sip-market", SIP_HEADER = "ticker,bar_time,open,high,low,close,volume";
/** The free plan serves SIP once it is fifteen minutes old; one more minute keeps a request clear of that line. */
export const SIP_DELAY_MS = 16 * 60_000;
/** Free file storage is 1,000 MB; writes stop well below it instead of removing anything. */
export const SIP_STORAGE_LIMIT = 400_000_000;
const BATCH = 2000;

export interface SipFiles {
  list(prefix: string): Promise<Array<{ name: string; bytes: number }>>;
  read(path: string): Promise<Buffer | null>;
  write(path: string, data: Buffer): Promise<void>;
  remove(paths: string[]): Promise<void>;
}
export interface SipSummary {
  session: string; source: "sip"; rows: number; stocks: number; intervals: number; expectedIntervals: number; csvSha256: string; bytes: number; reconciledAt: string;
  /** How the bars saved during the day compare with the final pull. */
  delayed: { intervals: number; bars: number; changed: number; addedLater: number; withdrawn: number };
}
const sha = (data: Buffer | string) => createHash("sha256").update(data).digest("hex");
const sessionTimes = (s: MarketSession) => ({ open: easternDateTimeToUtc(s.date, s.open).getTime(), close: easternDateTimeToUtc(s.date, s.close).getTime() });
const partName = (time: number) => `part-${new Date(time).toISOString().slice(11, 16).replace(":", "")}.csv.gz`;
const key = (b: IntradayBar) => `${b.ticker}|${b.bar_time}`;

/** Every fifteen-minute interval start of a session: 26 on a regular day, 14 on an early close. */
export function sessionIntervals(session: MarketSession): number[] {
  const { open, close } = sessionTimes(session), out: number[] = [];
  for (let t = open; t < close; t += DETAIL_MS) out.push(t);
  return out;
}
/** Intervals the free plan will serve now: finished, and finished at least sixteen minutes ago. */
export const availableIntervals = (session: MarketSession, now: Date) => sessionIntervals(session).filter((t) => t + DETAIL_MS + SIP_DELAY_MS <= now.getTime());

export function encodeBars(bars: IntradayBar[]): { data: Buffer; csvSha256: string } {
  const lines = [...bars].sort((a, b) => a.ticker < b.ticker ? -1 : a.ticker > b.ticker ? 1 : a.bar_time < b.bar_time ? -1 : 1).map((b) => `${b.ticker},${b.bar_time},${b.open},${b.high},${b.low},${b.close},${b.volume}\n`);
  const csv = `${SIP_HEADER}\n${lines.join("")}`;
  return { data: gzipSync(csv, { level: 9 }), csvSha256: sha(csv) };
}
export function decodeBars(data: Buffer): { bars: IntradayBar[]; csvSha256: string } {
  const csv = gunzipSync(data).toString("utf8"), lines = csv.split("\n");
  if (lines[0] !== SIP_HEADER) throw new Error("SIP file header is not the expected layout");
  const seen = new Set<string>();
  const bars = lines.slice(1).filter(Boolean).map((line): IntradayBar => {
    const p = line.split(","), bar = { ticker: p[0]!, bar_time: p[1]!, open: Number(p[2]), high: Number(p[3]), low: Number(p[4]), close: Number(p[5]), volume: Number(p[6]) };
    if (p.length !== 7 || ![bar.open, bar.high, bar.low, bar.close, bar.volume].every(Number.isFinite) || seen.has(key(bar))) throw new Error("SIP file holds an invalid or repeated bar");
    seen.add(key(bar)); return bar;
  });
  return { bars, csvSha256: sha(csv) };
}

type SipClient = Pick<AlpacaMarketDataClient, "getIntradayBars">;
/** SIP bars for [from, to), whole market. A symbol the provider refuses is set aside by halving; any other failure stops the pull. */
export async function fetchSip(client: SipClient, symbols: string[], from: number, to: number, refused: string[] = []): Promise<IntradayBar[]> {
  const one = async (batch: string[]): Promise<IntradayBar[]> => {
    // The provider includes a bar that starts exactly at the end time, so the request stops just before it.
    try { return await client.getIntradayBars(batch, "15Min", new Date(from).toISOString(), new Date(to - 1000).toISOString(), () => {}, "sip"); }
    catch (error) {
      if (!/invalid symbol/i.test(error instanceof Error ? error.message : "")) throw error;
      if (batch.length === 1) { refused.push(batch[0]!); return []; }
      const half = Math.ceil(batch.length / 2);
      return [...await one(batch.slice(0, half)), ...await one(batch.slice(half))];
    }
  };
  const out: IntradayBar[] = [];
  for (const batch of chunks([...new Set(symbols)].sort(), BATCH)) for (const bar of await one(batch)) { const t = Date.parse(bar.bar_time); if (t >= from && t < to) out.push(bar); }
  return out;
}
async function save(files: SipFiles, path: string, bars: IntradayBar[]): Promise<{ csvSha256: string; bytes: number }> {
  const { data, csvSha256 } = encodeBars(bars);
  await files.write(path, data);
  const back = await files.read(path);
  if (!back || decodeBars(back).csvSha256 !== csvSha256) throw new Error(`${path} did not read back as written`);
  return { csvSha256, bytes: data.length };
}
export async function storedBytes(files: SipFiles): Promise<number> {
  let total = 0;
  for (const day of await files.list("sip")) for (const f of await files.list(`sip/${day.name}`)) total += f.bytes;
  return total;
}
async function room(files: SipFiles) {
  const bytes = await storedBytes(files);
  if (bytes >= SIP_STORAGE_LIMIT) throw new Error(`SIP file storage holds ${Math.round(bytes / 1e6)} MB, at its ${SIP_STORAGE_LIMIT / 1e6} MB limit; nothing was written or removed`);
}

export interface DelayedReport { session: string; saved: Array<{ interval: string; bars: number }>; alreadySaved: number; emptyIntervals: string[]; refused: string[]; bytes: number }
/** During the session: every interval the plan now serves and that is not saved yet, so a missed run is made up by the next one. */
export async function collectDelayed(o: { client: SipClient; files: SipFiles; session: MarketSession; symbols: string[]; now: Date }): Promise<DelayedReport> {
  const report: DelayedReport = { session: o.session.date, saved: [], alreadySaved: 0, emptyIntervals: [], refused: [], bytes: 0 };
  const have = new Set((await o.files.list(`sip/${o.session.date}`)).map((f) => f.name));
  const ready = availableIntervals(o.session, o.now), missing = have.has("summary.json") ? [] : ready.filter((t) => !have.has(partName(t)));
  report.alreadySaved = ready.length - missing.length;
  if (!missing.length) return report;
  await room(o.files);
  // Neighbouring intervals share one pull.
  const spans: number[][] = [];
  for (const t of missing) { const last = spans.at(-1); if (last && t - last.at(-1)! === DETAIL_MS) last.push(t); else spans.push([t]); }
  for (const span of spans) {
    const by = new Map<number, IntradayBar[]>(span.map((t) => [t, []]));
    for (const bar of await fetchSip(o.client, o.symbols, span[0]!, span.at(-1)! + DETAIL_MS, report.refused)) by.get(Date.parse(bar.bar_time))?.push(bar);
    for (const [t, bars] of by) {
      const interval = new Date(t).toISOString();
      if (!bars.length) { report.emptyIntervals.push(interval); continue; }
      report.bytes += (await save(o.files, `sip/${o.session.date}/${partName(t)}`, bars)).bytes;
      report.saved.push({ interval, bars: bars.length });
    }
  }
  return report;
}

/** After the close: the whole session pulled again, checked for every interval, saved, read back and compared with what the day's delayed pulls held. */
export async function reconcileSession(o: { client: SipClient; files: SipFiles; session: MarketSession; symbols: string[]; now: Date }): Promise<SipSummary> {
  const dir = `sip/${o.session.date}`, expected = sessionIntervals(o.session);
  if (availableIntervals(o.session, o.now).length !== expected.length) throw new Error(`${o.session.date} is not fully available on SIP yet`);
  await room(o.files);
  const bars = await fetchSip(o.client, o.symbols, expected[0]!, expected.at(-1)! + DETAIL_MS);
  const seen = new Set(bars.map((b) => Date.parse(b.bar_time))), absent = expected.filter((t) => !seen.has(t));
  if (absent.length) throw new Error(`SIP returned nothing for ${absent.length} of ${expected.length} intervals of ${o.session.date}; it is not marked complete`);
  const final = new Map(bars.map((b) => [key(b), b])), delayed = { intervals: 0, bars: 0, changed: 0, addedLater: 0, withdrawn: 0 }, parts = (await o.files.list(dir)).map((f) => f.name).filter((n) => n.startsWith("part-"));
  const covered = new Set<number>(), early = new Set<string>();
  for (const name of parts) {
    const data = await o.files.read(`${dir}/${name}`);
    if (!data) continue;
    delayed.intervals++;
    for (const b of decodeBars(data).bars) {
      const now = final.get(key(b));
      covered.add(Date.parse(b.bar_time)); early.add(key(b)); delayed.bars++;
      if (!now) delayed.withdrawn++;
      else if (now.open !== b.open || now.high !== b.high || now.low !== b.low || now.close !== b.close || now.volume !== b.volume) delayed.changed++;
    }
  }
  for (const b of bars) if (covered.has(Date.parse(b.bar_time)) && !early.has(key(b))) delayed.addedLater++;
  const saved = await save(o.files, `${dir}/final.csv.gz`, bars);
  const summary: SipSummary = { session: o.session.date, source: "sip", rows: bars.length, stocks: new Set(bars.map((b) => b.ticker)).size, intervals: seen.size, expectedIntervals: expected.length, csvSha256: saved.csvSha256, bytes: saved.bytes, reconciledAt: o.now.toISOString(), delayed };
  await o.files.write(`${dir}/summary.json`, Buffer.from(JSON.stringify(summary)));
  // The interval files are now contained in a verified final file.
  if (parts.length) await o.files.remove(parts.map((n) => `${dir}/${n}`));
  return summary;
}
export async function readSummary(files: SipFiles, session: string): Promise<SipSummary | null> {
  const data = await files.read(`sip/${session}/summary.json`);
  return data ? JSON.parse(data.toString("utf8")) as SipSummary : null;
}
/** A reconciled session, checked against its fingerprint. */
export async function readSession(files: SipFiles, session: string): Promise<IntradayBar[]> {
  const summary = await readSummary(files, session), data = summary ? await files.read(`sip/${session}/final.csv.gz`) : null;
  if (!summary || !data) throw new Error(`SIP for ${session} has not been reconciled`);
  const { bars, csvSha256 } = decodeBars(data);
  if (csvSha256 !== summary.csvSha256 || bars.length !== summary.rows) throw new Error(`SIP file for ${session} does not match its fingerprint`);
  return bars;
}

/** The day so far: the reconciled file when there is one, otherwise the intervals saved during the session. */
export async function readDay(files: SipFiles, session: string): Promise<IntradayBar[]> {
  const parts = (await files.list(`sip/${session}`)).map((f) => f.name).filter((n) => n.startsWith("part-")).sort();
  if (await readSummary(files, session)) return readSession(files, session);
  // A full market day is over 200,000 bars, so bars are added one at a time: spreading them into one call overflows the call stack.
  const bars: IntradayBar[] = [];
  for (const name of parts) { const data = await files.read(`sip/${session}/${name}`); if (data) for (const bar of decodeBars(data).bars) bars.push(bar); }
  return bars;
}
/** Whether the after-close research has work, and a plain sentence saying why not when it has none. */
export function researchDecision(session: string | null, reviewedThrough: string): { run: boolean; reason: string } {
  if (session === null) return { run: false, reason: "No finished session to review yet." };
  if (session <= reviewedThrough) return { run: false, reason: `Already done: all seven departments were reviewed through ${reviewedThrough}, and ${session} is the latest finished session. Nothing was missed.` };
  return { run: true, reason: `Reviewing ${session}; the last saved review ends ${reviewedThrough || "nowhere yet"}.` };
}

/** Files on disk, for tests and measurement runs. */
export function localSipFiles(root: string): SipFiles {
  const at = (path: string) => join(root, path);
  return {
    async list(prefix) {
      const entries = await readdir(at(prefix), { withFileTypes: true }).catch(() => []);
      return Promise.all(entries.map(async (e) => ({ name: e.name, bytes: e.isFile() ? (await readFile(at(`${prefix}/${e.name}`))).length : 0 })));
    },
    read: (path) => readFile(at(path)).catch(() => null),
    async write(path, data) { await mkdir(dirname(at(path)), { recursive: true }); await writeFile(at(path), data); },
    async remove(paths) { for (const p of paths) await rm(at(p), { force: true }); },
  };
}
