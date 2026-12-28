import type { SupabaseClient } from "@supabase/supabase-js";
import { appendFile, mkdir, rm, stat, writeFile } from "node:fs/promises";
import { createWriteStream } from "node:fs";
import { once } from "node:events";
import { join } from "node:path";
import { ZipFile } from "yazl";
import { sha256File } from "../src/market-data/archive-client";
import { addUtcDays, completedSessions, easternDate } from "../src/market-data/calendar";
import { driveFromEnv } from "../src/market-data/drive-client";
import { chunks } from "../src/market-data/gaps";
import { BARS_ENTRY, INTRADAY_HEADER, inspectIntradayCsv, intradayCsvLine, verifyZip, writeLines } from "../src/market-data/intraday-archive";
import { storeVerified } from "../src/market-data/raw-history";
import type { DailyColumns } from "../src/market-data/retention-screen";
import { auditScreening, type LiveQualification } from "../src/market-data/screening-audit";
import { localSipFiles, readSession, readSummary, SIP_DELAY_MS, type SipFiles } from "../src/market-data/sip-market";
import type { IntradayBar } from "../src/market-data/types";
import { failureReason } from "../src/market-data/collection-attempts";
import { marketSymbols, sipClient, SIP_WEEK } from "./sip-market";

// Saturday's hindsight audit of the week's screening on verified SIP prices, then the week's move to Google Drive for the stocks
// that qualified. A full-market session leaves ASTR's file storage only when it is older than the latest week, was archived, and
// still matches the fingerprint that was archived. Live qualification times are read, never written.
const arg = (name: string) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : undefined; };
interface Marker { fileName: string; fileId: string; csvSha256: string; rows: number; stocks: number; sessions: Record<string, string>; archivedAt: string }

const started = Date.now(), now = arg("now") ? new Date(arg("now")!) : new Date(), write = process.argv.includes("--write"), workDir = arg("work-dir") ?? "/tmp/astr/screening-audit";
const client = sipClient(), today = easternDate(now), notes: string[] = [];
await mkdir(workDir, { recursive: true });
const db = process.env["SUPABASE_URL"] ? (await import("../src/integrations/supabase/client.server")).supabaseAdmin as unknown as SupabaseClient : null;
const local = arg("local-sip"), files: SipFiles = local ? localSipFiles(local) : await (await import("../src/market-data/sip-files")).openSipFiles(db!, { create: false });
const done = completedSessions(await client.getCalendar(addUtcDays(today, -200), today), now, SIP_DELAY_MS / 60_000).map((s) => s.date);
// The latest calendar week that has a completed session: Monday to Friday, fewer around holidays.
const last = done.at(-1)!, weekday = new Date(`${last}T00:00:00Z`).getUTCDay(), monday = addUtcDays(last, 1 - weekday), week = done.filter((d) => d >= monday);
const ready: string[] = [];
for (const s of week) if (await readSummary(files, s)) ready.push(s); else notes.push(`${s} has no verified SIP session, so it is not judged; the 4:30 PM run fills it if it is still within the latest ${SIP_WEEK} sessions`);
if (!ready.length) throw new Error("No verified SIP session is saved for this week; nothing was judged");

// Reference values come from SIP daily bars only: about four months, enough for the 63-session measures.
const dates = done.slice(-80), at = new Map(dates.map((d, i) => [d, i])), daily = new Map<string, DailyColumns & { o: Float64Array; h: Float64Array; l: Float64Array; c: Float64Array; v: Float64Array }>();
for (const batch of chunks(await marketSymbols(client), 1000)) for (const b of await client.getDailyBars(batch, dates[0]!, addUtcDays(dates.at(-1)!, 1), () => {}, "sip")) {
  const i = at.get(b.bar_date);
  if (i === undefined) continue;
  let s = daily.get(b.ticker);
  if (!s) { const col = () => new Float64Array(dates.length).fill(NaN); s = { o: col(), h: col(), l: col(), c: col(), v: col() }; daily.set(b.ticker, s); }
  s.o[i] = b.open; s.h[i] = b.high; s.l[i] = b.low; s.c[i] = b.close; s.v[i] = b.volume;
}
const live: LiveQualification[] = [], scanned = new Set<string>(), retained = new Set<string>();
if (db) {
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from("intraday_qualifications").select("session_date,ticker,qualified_at,reasons").gte("session_date", ready[0]!).lte("session_date", ready.at(-1)!).order("session_date").order("ticker").range(from, from + 999);
    if (error) throw new Error(`Live qualification times could not be read: ${error.message}`);
    live.push(...data as LiveQualification[]);
    if (data.length < 1000) break;
  }
  for (const r of await new (await import("../src/market-data/intraday-universe-store")).IntradayUniverseStore().readAll()) { scanned.add(r.ticker); if (r.retained) retained.add(r.ticker); }
}
for (const s of ready) if (!live.some((q) => q.session_date === s)) notes.push(`${s} has no live qualification record, so its live-against-SIP comparison is empty`);
const cache = new Map<string, IntradayBar[]>(), bars = async (s: string) => { let b = cache.get(s); if (!b) { b = await readSession(files, s); cache.set(s, b); } return b; };
const { keep, report } = await auditScreening({ sessions: ready, dates, daily, bars, live, scanned });

// Older history keeps the stocks that qualified, live or in hindsight, plus those already on the list.
for (const t of retained) keep.add(t);
const drive = write ? driveFromEnv() : null, dir = join(workDir, "archive"), csv = join(dir, BARS_ENTRY), zipPath = join(dir, "archive.zip");
await rm(dir, { recursive: true, force: true }); await mkdir(dir, { recursive: true });
const csvSha = await writeLines(csv, INTRADAY_HEADER, (async function* () { for (const s of ready) yield (await bars(s)).filter((b) => keep.has(b.ticker)).map(intradayCsvLine).join(""); })());
const contents = await inspectIntradayCsv(csv), zip = new ZipFile(), out = createWriteStream(zipPath, { flags: "wx" });
zip.addFile(csv, BARS_ENTRY); zip.end(); zip.outputStream.pipe(out); await once(out, "close");
const fileName = `astr-15m-sip-${ready[0]}_${ready.at(-1)}-${csvSha.slice(0, 12)}.zip`, zipSha = await sha256File(zipPath);
await verifyZip(zipPath, dir, { zipSha, csvSha, contents });
const archive = { fileName, bars: contents.rows, stocks: contents.tickers, megabytes: Math.round((await stat(zipPath)).size / 1e5) / 10, saved: false, removedSessions: [] as string[] };
if (write && !drive) notes.push("Google Drive sign-in is not configured, so the week was not archived and nothing was removed");
if (write && drive) {
  const kept = await storeVerified(drive, zipPath, fileName, zipSha, async (path) => { await verifyZip(path, dir, { csvSha, contents }); });
  const sessions: Record<string, string> = {};
  for (const s of ready) sessions[s] = (await readSummary(files, s))!.csvSha256;
  await files.write(`archived/${ready[0]}_${ready.at(-1)}.json`, Buffer.from(JSON.stringify({ fileName, fileId: kept.fileId, csvSha256: csvSha, rows: contents.rows, stocks: contents.tickers, sessions, archivedAt: new Date().toISOString() } satisfies Marker)));
  archive.saved = true;
  const fingerprints = new Map<string, string>();
  for (const f of await files.list("archived")) { const m = await files.read(`archived/${f.name}`); if (m) for (const [s, sum] of Object.entries((JSON.parse(m.toString("utf8")) as Marker).sessions)) fingerprints.set(s, sum); }
  const latest = new Set(done.slice(-SIP_WEEK));
  for (const day of await files.list("sip")) {
    const summary = await readSummary(files, day.name);
    if (latest.has(day.name) || day.name >= today || !summary || fingerprints.get(day.name) !== summary.csvSha256) continue;
    await files.remove([`sip/${day.name}/final.csv.gz`, `sip/${day.name}/summary.json`]); archive.removedSessions.push(day.name);
  }
}
await rm(dir, { recursive: true, force: true });
const path = `data/research/screening/${ready.at(-1)}.json`, text = JSON.stringify({ ...report, archive, notes });
if (write) { await mkdir("data/research/screening", { recursive: true }); await writeFile(path, text); }
const { days, ...brief } = report;
const summary = { mode: write ? "written" : "dry_run", ...brief, weekMovesNeverPicked: report.weekMovesNeverPicked.count, days: (days as Array<Record<string, unknown>>).map((d) => ({ session: d["session"], stocksTraded: d["stocksTraded"], live: d["liveQualified"], sip: d["sipQualified"], confirmed: d["confirmed"] })), archive, notes, seconds: Math.round((Date.now() - started) / 1000), reportBytes: Buffer.byteLength(text) };
console.log(JSON.stringify(summary, null, 1));
if (process.env["GITHUB_STEP_SUMMARY"]) await appendFile(process.env["GITHUB_STEP_SUMMARY"], `### Weekly screening audit: ${ready[0]} to ${ready.at(-1)}\n\n\`\`\`json\n${JSON.stringify(summary, null, 1)}\n\`\`\`\n`);
for (const n of notes) console.log(`::warning::${failureReason(n)}`);
