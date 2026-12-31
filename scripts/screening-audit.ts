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
import { localSipFiles, readSession, readSummary, reconcileSession, SIP_DELAY_MS, type SipFiles } from "../src/market-data/sip-market";
import type { IntradayBar } from "../src/market-data/types";
import { beginAttempt, failureReason, scheduledFor } from "../src/market-data/collection-attempts";
import { AUDIT_MODE, AUDIT_NAME, calendarStart, cleanupDecision, finishedWeeks, mondayOf, readVerdicts, saveVerdict, weeksOwed, type AuditVerdict } from "../src/market-data/weekend-gate";
import { marketSymbols, sipClient, SIP_WEEK } from "./sip-market";

// Saturday's hindsight audit of the week's screening on verified SIP prices, then the week's move to Google Drive for the stocks
// that qualified. It runs before the Google Drive backup and leaves one verdict per week; without a passed verdict nothing is cleaned up.
// A trading day whose verified prices are missing is pulled first; if it still cannot be filled, the week is judged on the days it has,
// saved as incomplete, and tried again next time. A full-market session leaves ASTR's file storage only when it is older than the latest week, was archived, and
// still matches the fingerprint that was archived. Live qualification times are read, never written.
//   --write        save the report, verdict and copies (otherwise a check that changes nothing)
//   --week DATE    judge that date's week again; without it, the latest finished week and any earlier week still owed an audit
const arg = (name: string) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : undefined; };
interface Marker { fileName: string; fileId: string; csvSha256: string; rows: number; stocks: number; sessions: Record<string, string>; archivedAt: string }

const started = new Date(), now = arg("now") ? new Date(arg("now")!) : started, write = process.argv.includes("--write"), workDir = arg("work-dir") ?? "/tmp/astr/screening-audit", local = arg("local-sip");
const db = process.env["SUPABASE_URL"] ? (await import("../src/integrations/supabase/client.server")).supabaseAdmin as unknown as SupabaseClient : null;
const finish = write && db && !local ? await beginAttempt(db, { source: "audit", trigger: process.env["ASTR_TRIGGER"] || "manual", scheduled_for: scheduledFor(process.env["ASTR_SCHEDULE"], started), started_at: started.toISOString() }, AUDIT_NAME) : null;
try {
  const { problems, last, bars } = await main();
  for (const p of problems) console.log(`::error::${failureReason(p)}`);
  if (problems.length) process.exitCode = 1;
  await finish?.({ finished_at: new Date().toISOString(), status: problems.length ? "failed" : "success", mode: AUDIT_MODE, session_date: last, bars_received: bars, bars_saved: bars, failure_reason: problems[0] ? failureReason(problems[0]) : null });
} catch (error) {
  console.error(`::error::${failureReason(error)}`); process.exitCode = 1;
  await finish?.({ finished_at: new Date().toISOString(), status: "failed", mode: AUDIT_MODE, session_date: null, bars_received: null, bars_saved: null, failure_reason: failureReason(error) });
}

async function main() {
  await mkdir(workDir, { recursive: true });
  const client = sipClient(), today = easternDate(now), files: SipFiles = local ? localSipFiles(local) : await (await import("../src/market-data/sip-files")).openSipFiles(db!, { create: write });
  const verdicts = await readVerdicts(files);
  const calendar = completedSessions(await client.getCalendar(calendarStart(today, 320, verdicts), today), now, SIP_DELAY_MS / 60_000), done = calendar.map((s) => s.date);
  const weeks = finishedWeeks(done, now), asked = arg("week"), latest = [...weeks.keys()].at(-1);
  if (!latest) throw new Error("No trading week has finished");
  if (asked && !weeks.has(mondayOf(asked))) throw new Error(`The week of ${asked} has not finished or is too long ago`);
  // A passed week is not judged twice, unless its copy to Google Drive still has to be made.
  const unarchived = [...weeks.keys()].filter((w) => verdicts.get(w)?.status === "passed" && !verdicts.get(w)!.archived);
  const todo = asked ? [mondayOf(asked)] : write ? [...new Set([...weeksOwed(weeks, verdicts), ...unarchived])].sort() : [latest];
  if (!todo.length) console.log(`::notice title=Saturday audit::Already done: the week of ${latest} passed its audit and was copied to Google Drive.`);
  const symbols = todo.length ? await marketSymbols(client) : [], problems: string[] = [];
  let bars = 0;
  for (const week of todo) {
    const sessions = weeks.get(week)!;
    let verdict: AuditVerdict | null = null;
    try { const r = await auditWeek(week, sessions); verdict = r.verdict; bars += r.bars; problems.push(...r.problems); }
    catch (error) {
      const reason = failureReason(error);
      problems.push(`Week of ${week}: ${reason}`);
      if (write) verdict = await saveVerdict(files, { week, sessions, missing: [], status: "failed", reason, archived: false, checkedAt: started.toISOString() }, null);
    }
    if (write && verdict) verdicts.set(week, verdict);
  }
  const cleanup = cleanupDecision(weeks, verdicts), removed = write && cleanup.allowed ? await removeOldSessions() : [];
  const outcome = { mode: write ? "written" : "dry_run", weeksJudged: todo, cleanup, removedSessions: removed, problems, seconds: Math.round((Date.now() - started.getTime()) / 1000) };
  console.log(JSON.stringify(outcome, null, 1));
  if (process.env["GITHUB_STEP_SUMMARY"]) await appendFile(process.env["GITHUB_STEP_SUMMARY"], `### Saturday audit result\n\n- Weeks judged: ${todo.join(", ") || "none, already done"}\n- Cleanup: ${cleanup.allowed ? "allowed" : "held"}. ${cleanup.reason}\n${problems.map((p) => `- Problem: ${p}\n`).join("")}\n`);
  return { problems, last: weeks.get(todo.at(-1) ?? latest)!.at(-1)!, bars };

  async function auditWeek(monday: string, week: string[]) {
    const notes: string[] = [], ready: string[] = [], missing: AuditVerdict["missing"] = [], problems: string[] = [];
    for (const s of week) {
      if (await readSummary(files, s)) { ready.push(s); continue; }
      if (!write) { missing.push({ session: s, reason: "no verified SIP session is saved" }); continue; }
      try { await reconcileSession({ client, files, session: calendar.find((c) => c.date === s)!, symbols, now }); ready.push(s); notes.push(`${s} had no verified SIP session and was filled now`); }
      catch (error) { missing.push({ session: s, reason: failureReason(error) }); }
    }
    for (const m of missing) notes.push(`${m.session} is not judged: ${m.reason}`);
    if (!ready.length) throw new Error(`No verified SIP session is saved for the week; nothing was judged (${missing[0]?.reason})`);

    // Reference values come from SIP daily bars only: about four months, enough for the 63-session measures.
    const dates = done.filter((d) => d <= week.at(-1)!).slice(-80), at = new Map(dates.map((d, i) => [d, i])), daily = new Map<string, DailyColumns & { o: Float64Array; h: Float64Array; l: Float64Array; c: Float64Array; v: Float64Array }>();
    for (const batch of chunks(symbols, 1000)) for (const b of await client.getDailyBars(batch, dates[0]!, addUtcDays(dates.at(-1)!, 1), () => {}, "sip")) {
      const i = at.get(b.bar_date);
      if (i === undefined) continue;
      let s = daily.get(b.ticker);
      if (!s) { const col = () => new Float64Array(dates.length).fill(NaN); s = { o: col(), h: col(), l: col(), c: col(), v: col() }; daily.set(b.ticker, s); }
      s.o[i] = b.open; s.h[i] = b.high; s.l[i] = b.low; s.c[i] = b.close; s.v[i] = b.volume;
    }
    const unpriced = ready.filter((s) => !(daily.get("SPY")?.c[at.get(s)!]! > 0));
    if (unpriced.length) throw new Error(`Consolidated daily prices are not available for ${unpriced.join(", ")}, so the week cannot be judged`);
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
    // An incomplete week is not copied: it would only be copied again, whole, once the missing day is filled.
    const complete = !missing.length, drive = write && complete ? driveFromEnv() : null, dir = join(workDir, "archive"), csv = join(dir, BARS_ENTRY), zipPath = join(dir, "archive.zip");
    await rm(dir, { recursive: true, force: true }); await mkdir(dir, { recursive: true });
    const csvSha = await writeLines(csv, INTRADAY_HEADER, (async function* () { for (const s of ready) yield (await bars(s)).filter((b) => keep.has(b.ticker)).map(intradayCsvLine).join(""); })());
    const contents = await inspectIntradayCsv(csv), zip = new ZipFile(), out = createWriteStream(zipPath, { flags: "wx" });
    zip.addFile(csv, BARS_ENTRY); zip.end(); zip.outputStream.pipe(out); await once(out, "close");
    const fileName = `astr-15m-sip-${ready[0]}_${ready.at(-1)}-${csvSha.slice(0, 12)}.zip`, zipSha = await sha256File(zipPath);
    await verifyZip(zipPath, dir, { zipSha, csvSha, contents });
    // What the day's fifteen-minute file covers, beside the daily prices the provider has for the same day.
    const coverage = [];
    for (const s of ready) {
      const summary = (await readSummary(files, s))!, seen = new Set((await bars(s)).map((b) => b.ticker)), i = at.get(s)!, absent = [...daily].filter(([t, d]) => d.v[i]! > 0 && !seen.has(t)).map(([t]) => t).sort();
      coverage.push({ session: s, intervals: summary.intervals, expectedIntervals: summary.expectedIntervals, stocks: summary.stocks, bars: summary.rows, tradedWithoutFifteenMinuteBar: { count: absent.length, first: absent.slice(0, 25) } });
    }
    const archive = { fileName, bars: contents.rows, stocks: contents.tickers, megabytes: Math.round((await stat(zipPath)).size / 1e5) / 10, saved: false };
    if (write && complete && !drive) problems.push("Google Drive sign-in is not configured, so the week was not copied");
    if (drive) try {
      const kept = await storeVerified(drive, zipPath, fileName, zipSha, async (path) => { await verifyZip(path, dir, { csvSha, contents }); });
      const sessions: Record<string, string> = {};
      for (const s of ready) sessions[s] = (await readSummary(files, s))!.csvSha256;
      await files.write(`archived/${ready[0]}_${ready.at(-1)}.json`, Buffer.from(JSON.stringify({ fileName, fileId: kept.fileId, csvSha256: csvSha, rows: contents.rows, stocks: contents.tickers, sessions, archivedAt: new Date().toISOString() } satisfies Marker)));
      archive.saved = true;
    } catch (error) { problems.push(`The week was judged, but its copy to Google Drive failed: ${failureReason(error)}`); }
    await rm(dir, { recursive: true, force: true });
    const text = JSON.stringify({ ...report, coverage, missing, archive, notes });
    let verdict: AuditVerdict | null = null;
    if (write) {
      const status = complete ? "passed" as const : "incomplete" as const;
      verdict = await saveVerdict(files, { week: monday, sessions: week, missing, status, reason: null, archived: archive.saved, checkedAt: started.toISOString() }, text);
      if (!local) { await mkdir("data/research/screening", { recursive: true }); await writeFile(`data/research/screening/${week.at(-1)}.json`, text); }
    }
    if (!complete) problems.push(`Week of ${monday} is incomplete: ${missing.map((m) => `${m.session} (${m.reason})`).join("; ")}`);
    const { days, ...brief } = report;
    const summary = { mode: write ? "written" : "dry_run", ...brief, coverage: coverage.map((c) => ({ ...c, tradedWithoutFifteenMinuteBar: c.tradedWithoutFifteenMinuteBar.count })), weekMovesNeverPicked: report.weekMovesNeverPicked.count, days: (days as Array<Record<string, unknown>>).map((d) => ({ session: d["session"], stocksTraded: d["stocksTraded"], live: d["liveQualified"], sip: d["sipQualified"], confirmed: d["confirmed"] })), missing, archive, notes, reportBytes: Buffer.byteLength(text) };
    console.log(JSON.stringify(summary, null, 1));
    if (process.env["GITHUB_STEP_SUMMARY"]) await appendFile(process.env["GITHUB_STEP_SUMMARY"], `### Weekly screening audit: ${week[0]} to ${week.at(-1)}\n\n\`\`\`json\n${JSON.stringify(summary, null, 1)}\n\`\`\`\n`);
    for (const n of notes) console.log(`::warning::${failureReason(n)}`);
    return { verdict, bars: archive.bars, problems };
  }

  /** Full-market sessions older than the latest five whose archived fingerprint still matches. */
  async function removeOldSessions() {
    const fingerprints = new Map<string, string>(), gone: string[] = [], keep = new Set(done.slice(-SIP_WEEK));
    for (const f of await files.list("archived")) { const m = await files.read(`archived/${f.name}`); if (m) for (const [s, sum] of Object.entries((JSON.parse(m.toString("utf8")) as Marker).sessions)) fingerprints.set(s, sum); }
    for (const day of await files.list("sip")) {
      const summary = await readSummary(files, day.name);
      if (keep.has(day.name) || day.name >= today || !summary || fingerprints.get(day.name) !== summary.csvSha256) continue;
      await files.remove([`sip/${day.name}/final.csv.gz`, `sip/${day.name}/summary.json`]); gone.push(day.name);
    }
    return gone;
  }
}
