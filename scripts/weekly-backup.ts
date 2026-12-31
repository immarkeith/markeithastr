import type { SupabaseClient } from "@supabase/supabase-js";
import { appendFile } from "node:fs/promises";
import { AlpacaMarketDataClient } from "../src/market-data/alpaca";
import { retrieveArchive } from "../src/market-data/archive-client";
import { loadArchiveRegistry } from "../src/market-data/archive-registry";
import { addUtcDays, completedSessions, easternDate } from "../src/market-data/calendar";
import { beginAttempt, failureReason, scheduledFor, type CollectionAttempt } from "../src/market-data/collection-attempts";
import { isHeld, loadCollectionHolds } from "../src/market-data/collection-holds";
import { archiveDaily, type DailyArchiveReport } from "../src/market-data/daily-archive";
import { checkDriveAccess, driveFromEnv, type DriveAccessReport } from "../src/market-data/drive-client";
import { CORE_MARKET_TICKERS, STORAGE_STOP_BYTES } from "../src/market-data/intraday";
import { archiveIntraday, type ArchiveReport } from "../src/market-data/intraday-archive";
import { RETENTION_RULES } from "../src/market-data/retention-screen";
import { openSipFiles } from "../src/market-data/sip-files";
import { BACKUP_MODE, BACKUP_NAME, backupFinished, cleanupGate, type CleanupDecision } from "../src/market-data/weekend-gate";

type Mode = "access-test" | "dry-run" | "write";
function arg(name: string): string | undefined { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : undefined; }
const need = (name: string) => { const value = process.env[name]; if (!value) throw new Error(`Missing required setting: ${name}`); return value; };
const mb = (bytes: number) => Math.round(bytes / 1e6);
const yes = (value: boolean) => value ? "yes" : "NO";

/**
 * The Saturday backup, in order: check the previous trading week and recover what is missing; prove Google Drive sign-in and
 * permissions; merge daily bars into the Drive files; archive fifteen-minute sessions and clean up verified rows older than 30 days;
 * report. It follows the Saturday audit: copies are always made, but rows are deleted only when every finished week has passed its audit.
 * --if-needed (Sunday) does nothing when the weekend's backup already finished with its cleanup. Modes: access-test (Drive only, with a throwaway file), dry-run (builds and checks everything, changes nothing), write.
 */
async function run() {
  const started = new Date(), mode = (arg("mode") ?? "dry-run") as Mode, workDir = arg("work-dir") ?? "/tmp/astr/weekly-backup";
  if (!["access-test", "dry-run", "write"].includes(mode)) throw new Error("Use --mode access-test, dry-run or write");
  const write = mode === "write", errors: string[] = [], missing: string[] = [], lines: string[] = [`## ASTR weekly backup — ${mode}`, ""];
  const drive = driveFromEnv();
  let access: DriveAccessReport | null = null, daily: DailyArchiveReport | null = null, intraday: ArchiveReport | null = null, recovered = 0, databaseBytes: number | null = null, cleanup: CleanupDecision | null = null;

  if (mode === "access-test") {
    if (!drive) throw new Error("Google Drive sign-in is not configured: GDRIVE_CLIENT_ID, GDRIVE_CLIENT_SECRET and GDRIVE_REFRESH_TOKEN are all required");
    access = await checkDriveAccess(drive, { archiveFileId: process.env["GDRIVE_ARCHIVE_FILE_ID"], folderId: process.env["GDRIVE_FOLDER_ID"], temporaryFile: true, workDir });
    await finish();
    return;
  }

  const client = new AlpacaMarketDataClient({ keyId: need("ALPACA_LIVE_KEY_ID"), secretKey: need("ALPACA_LIVE_SECRET_KEY"), tradingBaseUrl: process.env["ALPACA_LIVE_ENDPOINT"] || "https://api.alpaca.markets" });
  need("SUPABASE_URL");
  const { supabaseAdmin } = await import("../src/integrations/supabase/client.server");
  const db = supabaseAdmin as unknown as SupabaseClient;

  if (process.argv.includes("--if-needed")) {
    const { data, error } = await db.from("collection_attempts").select("started_at,status,mode,failure_reason").eq("source", "archive").gte("started_at", new Date(started.getTime() - 40 * 3_600_000).toISOString()).limit(200);
    if (!error && backupFinished(data as CollectionAttempt[])) { console.log("::notice title=Weekend backup::Already done this weekend, cleanup included."); return; }
  }
  const complete = write ? await beginAttempt(db, { source: "archive", trigger: process.env["ASTR_TRIGGER"] || "manual", scheduled_for: scheduledFor(process.env["ASTR_SCHEDULE"], started), started_at: started.toISOString() }, BACKUP_NAME) : null;

  // 1. Previous trading week: every finished session is checked interval by interval, and missing bars are recovered first.
  const today = easternDate(started), holds = await loadCollectionHolds();
  let week: string[] = [];
  try {
    week = completedSessions(await client.getCalendar(addUtcDays(today, -10), today), started).map((s) => s.date).filter((d) => d >= addUtcDays(today, -7));
    const { runIntraday } = await import("../src/market-data/intraday-run");
    for (const session of week) try {
      const outcome = await runIntraday({ now: started, client, write, audit: true, session, automatic: { market: [...CORE_MARKET_TICKERS] } });
      recovered += outcome.barsSaved;
      if (outcome.status === "failed") missing.push(`${session}: fifteen-minute bars incomplete — ${outcome.failure}`);
    } catch (error) { errors.push(`Fifteen-minute check of ${session}: ${failureReason(error)}`); }
  } catch (error) { errors.push(`Trading calendar: ${failureReason(error)}`); }
  if (write) try {
    const [{ runCatchUp }, { openHistory, archiveAwareStore }, { SupabaseMarketDataStore }] = await Promise.all([import("../src/market-data/catch-up"), import("../src/market-data/history"), import("../src/market-data/supabase-store")]);
    const history = await openHistory({ includeDatabase: false });
    const result = await runCatchUp(client, archiveAwareStore(new SupabaseMarketDataStore(), history), { mode: "daily", archiveLastDate: history.lastDate, approvalHolds: holds });
    recovered += result.newBars;
    if (result.unresolvedGaps > 0) missing.push(`${result.unresolvedGaps} daily closing price(s) could not be recovered`);
  } catch (error) { errors.push(`Daily closing prices: ${failureReason(error)}`); }
  for (const session of week) {
    const { count, error } = await db.from("daily_bars").select("ticker", { count: "exact", head: true }).eq("bar_date", session);
    if (error) errors.push(`Daily count for ${session}: ${error.message}`);
    else if (!count) missing.push(`${session}: no daily closing prices stored${isHeld(session, holds) ? " (on hold, awaiting your approval)" : ""}`);
  }
  for (const hold of holds) missing.push(`${hold.start} to ${hold.end}: not collected — ${hold.reason}`);

  // 2. Google Drive sign-in and permissions. Nothing is uploaded or deleted unless this passes.
  if (!drive) errors.push("Google Drive sign-in is not configured, so nothing was uploaded or deleted");
  else {
    access = await checkDriveAccess(drive, { archiveFileId: process.env["GDRIVE_ARCHIVE_FILE_ID"], folderId: process.env["GDRIVE_FOLDER_ID"], temporaryFile: false, workDir });
    if (!access.ok) errors.push(...access.problems.map((p) => `Google Drive: ${p}`));
  }
  const usable = drive && access?.ok ? drive : null;

  // 3. Daily bars: the original 2020–2026 file is only read; ASTR's own files are updated and verified.
  try {
    const base = (await loadArchiveRegistry())[0]!;
    daily = await archiveDaily({ store: new (await import("../src/market-data/daily-archive-store")).SupabaseDailyArchiveStore(), drive: usable, write, workDir: `${workDir}/daily`, base,
      baseCsv: async () => (await retrieveArchive(base)).csvPath });
    errors.push(...daily.errors.map((e) => `Daily archive ${e}`));
  } catch (error) { errors.push(`Daily archive: ${failureReason(error)}`); }

  // 4. Fifteen-minute sessions: upload, download again, verify, and only then clean up verified rows older than 30 days.
  cleanup = await cleanupGate(client, () => openSipFiles(db, { create: false }), started);
  try {
    intraday = await archiveIntraday({ store: new (await import("../src/market-data/intraday-archive-store")).SupabaseIntradayArchiveStore(), drive: usable, now: started, write, cleanup, workDir: `${workDir}/intraday` });
    errors.push(...intraday.blocked.map((b) => `Fifteen-minute archive ${b.id}: ${b.reason}`));
  } catch (error) { errors.push(`Fifteen-minute archive: ${failureReason(error)}`); }

  const size = await supabaseAdmin.rpc("intraday_storage_report");
  const bytes = Number((size.data as { database_bytes?: number } | null)?.database_bytes);
  if (!size.error && Number.isFinite(bytes)) databaseBytes = bytes;
  await finish();
  // A held cleanup is recorded beside a successful copy, so Sunday knows to come back to it.
  const reason = errors[0] ?? (cleanup.allowed ? null : `Cleanup held: ${cleanup.reason}`);
  await complete?.({ finished_at: new Date().toISOString(), status: errors.length ? "failed" : usable ? "success" : "skipped", mode: BACKUP_MODE, session_date: null,
    bars_received: recovered, bars_saved: (daily?.volumes.reduce((n, v) => n + v.added, 0) ?? 0) + (intraday?.archived.reduce((n, a) => n + a.rows, 0) ?? 0), failure_reason: reason ? failureReason(reason) : null });

  async function finish() {
    if (access) {
      errors.push(...(mode === "access-test" ? access.problems.map((p) => `Google Drive: ${p}`) : []));
      lines.push("### Google Drive access", `- Signed in: ${yes(access.signedIn)} (permissions: ${access.scopes.join(", ") || "none"})`,
        `- Reach: ${access.reach === "full" ? "all your Drive files" : access.reach === "app-files-only" ? "only files ASTR created" : "none"}`,
        `- Existing 2020–2026 archive: visible ${yes(access.archive.visible)}, can read ${yes(access.archive.canRead)}, can update ${yes(access.archive.canUpdate)}${access.archive.megabytes === null ? "" : `, ${access.archive.megabytes} MB`}`,
        `- Archive folder: visible ${yes(access.folder.visible)}, can create files ${yes(access.folder.canCreateFiles)}`,
        ...(access.temporaryFile.tested ? [`- Temporary test file: uploaded ${yes(access.temporaryFile.uploaded)}, read back exactly ${yes(access.temporaryFile.readBackMatches)}, replaced and read back exactly ${yes(access.temporaryFile.updateMatches)}, deleted ${yes(access.temporaryFile.removed)}`] : []),
        `- Free space in Google Drive: ${access.freeDriveMegabytes === null ? "not reported" : `${access.freeDriveMegabytes} MB`}`, "");
    }
    if (mode !== "access-test") {
      const dailyAdded = daily?.volumes.reduce((n, v) => n + v.added, 0) ?? 0, duplicates = daily?.volumes.reduce((n, v) => n + v.duplicatesPrevented, 0) ?? 0;
      const sessions = write ? intraday?.archived ?? [] : intraday?.wouldArchive ?? [];
      lines.push("### Results", `- Sessions checked this week: ${week.length ? week.join(", ") : "none"}`, `- Bars recovered before the backup: ${recovered}${write ? "" : " (dry run: nothing is written)"}`,
        `- Daily records ${write ? "added to" : "that would be added to"} Google Drive: ${dailyAdded}`, `- Duplicates prevented: ${duplicates}`,
        ...(daily?.volumes ?? []).map((v) => `  - ${v.fileName}: ${v.action}, ${v.rows} records, ${v.stocks} stocks, ${v.firstDate} to ${v.lastDate}, ${v.megabytes} MB${v.closed ? " — full, the next file starts after it" : ""}`),
        `- Fifteen-minute bars ${write ? "archived" : "that would be archived"}: ${sessions.reduce((n, a) => n + a.rows, 0)} in ${sessions.length} file(s)`,
        `- Database rows cleaned up after verification: ${intraday?.pruned.reduce((n, p) => n + p.rows, 0) ?? 0}`,
        `- Cleanup of rows older than 30 days: ${cleanup?.allowed ? "allowed" : "held, nothing deleted"}. ${cleanup?.reason ?? ""}`,
        `- Database size: ${databaseBytes === null ? "not read" : `${mb(databaseBytes)} MB, ${mb(RETENTION_RULES.warnBytes - databaseBytes)} MB below the ${mb(RETENTION_RULES.warnBytes)} MB warning; saving stops at ${mb(STORAGE_STOP_BYTES)} MB`}`, "",
        "### Missing data", ...(missing.length ? missing.map((m) => `- ${m}`) : ["- None found"]), "");
    }
    lines.push("### Errors", ...(errors.length ? errors.map((e) => `- ${e}`) : ["- None"]));
    const text = lines.join("\n");
    console.log(text);
    if (process.env["GITHUB_STEP_SUMMARY"]) await appendFile(process.env["GITHUB_STEP_SUMMARY"], `${text}\n`);
    if (errors.length || missing.some((m) => !m.includes("on hold") && !m.includes("not collected"))) process.exitCode = 1;
  }
}
run().catch((error) => { console.error(failureReason(error)); process.exitCode = 1; });
