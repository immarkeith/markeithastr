import type { SupabaseClient } from "@supabase/supabase-js";
import { appendFile, readFile } from "node:fs/promises";
import { AlpacaMarketDataClient } from "../src/market-data/alpaca";
import { addUtcDays, easternDate } from "../src/market-data/calendar";
import { failureReason, recordAttempt } from "../src/market-data/collection-attempts";
import { isHeld, loadCollectionHolds } from "../src/market-data/collection-holds";
import { archiveDaily, type DailyArchiveReport } from "../src/market-data/daily-archive";
import { parseRecoveryQueue, recoverDaily, sortedBarCursor, type DailyRecoveryReport } from "../src/market-data/daily-recovery";
import { checkDriveAccess, driveFromEnv, type DriveAccessReport } from "../src/market-data/drive-client";
import { CORE_MARKET_TICKERS } from "../src/market-data/intraday";
import { backfillIntraday, HISTORY_PREFIX, type BackfillReport } from "../src/market-data/intraday-backfill";
import { barKey, type DailyBar } from "../src/market-data/types";

type Phase = "all" | "daily" | "intraday";
function arg(name: string): string | undefined { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : undefined; }
const flag = (name: string) => process.argv.includes(`--${name}`);
const need = (name: string) => { const value = process.env[name]; if (!value) throw new Error(`Missing required setting: ${name}`); return value; };
const mb = (bytes: number) => Math.round(bytes / 1e6);
const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** Earliest session the free feed serves fifteen-minute bars for (measured Dec 2026). */
const INTRADAY_HISTORY_START = "2020-07-27";

/** Daily prices are not written while the regular collectors do: after the close on weekdays and during the Saturday backup. */
export function dailyCollectorsBusy(now: Date): boolean {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", hour: "2-digit", hourCycle: "h23" }).formatToParts(now).map((p) => [p.type, p.value]));
  const hour = Number(parts["hour"]), day = parts["weekday"];
  return day === "Sat" ? hour >= 9 && hour < 12 : day !== "Sun" && hour >= 16 && hour < 19;
}
function marketHours(now: Date): boolean {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", hour: "2-digit", hourCycle: "h23" }).formatToParts(now).map((p) => [p.type, p.value]));
  return parts["weekday"] !== "Sat" && parts["weekday"] !== "Sun" && Number(parts["hour"]) >= 9 && Number(parts["hour"]) < 17;
}
/** Shares the provider's per-minute allowance with the live collectors: requests are spaced, never sent in a burst. */
function paced(): typeof fetch {
  let next = 0;
  return async (input, init) => {
    const wait = Math.max(0, next - Date.now());
    // Slower while the market is open on weekdays, so the fifteen-minute collector always has most of the allowance.
    next = Math.max(next, Date.now()) + (marketHours(new Date()) ? 750 : 350);
    if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
    return fetch(input, init);
  };
}

/**
 * Historical recovery, in order: check Google Drive sign-in, permissions and free space; re-pull every listed trading date for the
 * whole stock list and save only bars ASTR does not hold, then merge them into ASTR's daily Drive file; recover original
 * fifteen-minute bars month by month straight into verified Drive files. Nothing is deleted, and every step can be run again.
 */
async function run() {
  const started = new Date(), phase = (arg("phase") ?? "all") as Phase, mode = arg("mode") ?? "dry-run", workDir = arg("work-dir") ?? "/tmp/astr/historical-recovery";
  if (!["all", "daily", "intraday"].includes(phase)) throw new Error("Use --phase all, daily or intraday");
  if (!["dry-run", "write"].includes(mode)) throw new Error("Use --mode dry-run or write");
  const write = mode === "write", maxMinutes = Number(arg("max-minutes") ?? 300), minFreeMb = Number(arg("min-free-mb") ?? (phase === "daily" ? 500 : 3000));
  if (!Number.isFinite(maxMinutes) || maxMinutes < 5 || !Number.isFinite(minFreeMb) || minFreeMb < 0) throw new Error("Invalid --max-minutes or --min-free-mb");
  const deadline = started.getTime() + maxMinutes * 60_000;
  const errors: string[] = [], notes: string[] = [], lines: string[] = [`## ASTR historical recovery — ${phase}, ${mode}`, ""];
  let access: DriveAccessReport | null = null, daily: DailyRecoveryReport | null = null, dailyArchive: DailyArchiveReport | null = null, intraday: BackfillReport | null = null, databaseBytes: number | null = null;

  // 1. Google Drive first: sign-in, permissions and free space. A real run does not begin without it.
  const drive = driveFromEnv();
  if (drive) {
    access = await checkDriveAccess(drive, { archiveFileId: process.env["GDRIVE_ARCHIVE_FILE_ID"], folderId: process.env["GDRIVE_FOLDER_ID"], temporaryFile: false, workDir: `${workDir}/access` });
    if (!access.ok) errors.push(...access.problems.map((p) => `Google Drive: ${p}`));
    else if (access.freeDriveMegabytes !== null && access.freeDriveMegabytes < minFreeMb) errors.push(`Google Drive has ${access.freeDriveMegabytes} MB free; this recovery needs at least ${minFreeMb} MB before it starts`);
  } else if (write) errors.push("Google Drive sign-in is not configured, so the recovery did not start");
  else notes.push("Google Drive sign-in is not configured here, so files were only built and checked locally");
  const usable = drive && access?.ok && !errors.length ? drive : null;
  if (write && !usable) { await finish(false); return; }

  const client = new AlpacaMarketDataClient({ keyId: need("ALPACA_LIVE_KEY_ID"), secretKey: need("ALPACA_LIVE_SECRET_KEY"), tradingBaseUrl: process.env["ALPACA_LIVE_ENDPOINT"] || "https://api.alpaca.markets", fetchImpl: paced() });
  need("SUPABASE_URL");
  const { supabaseAdmin } = await import("../src/integrations/supabase/client.server");
  const db = supabaseAdmin as unknown as SupabaseClient;
  const [{ openHistory }, { SupabaseMarketDataStore }, { SupabaseDailyDeltaReader }, { IntradayUniverseStore }] = await Promise.all([import("../src/market-data/history"), import("../src/market-data/supabase-store"),
    import("../src/market-data/history-store"), import("../src/market-data/intraday-universe-store")]);
  const history = await openHistory({ includeDatabase: false }), store = new SupabaseMarketDataStore();
  // The whole stock list ASTR knows: everything in the Drive history, everything stored, and the full screened market list.
  const tickers = [...new Set([...history.ranges.map((r) => r.ticker), ...(await store.getTickerRanges()).map((r) => r.ticker), ...(await new IntradayUniverseStore().readAll()).map((r) => r.ticker), ...CORE_MARKET_TICKERS])].sort();

  // 2. Daily bars: every listed date, whole stock list, only what is missing is saved.
  if (phase !== "intraday") try {
    const holds = await loadCollectionHolds(), today = easternDate(started);
    const listed = parseRecoveryQueue(await readFile(arg("queue") ?? "data/market-data/recovery-queue.csv", "utf8")).filter((d) => d < today);
    const held = flag("include-held") ? [] : listed.filter((d) => isHeld(d, holds));
    const dates = listed.filter((d) => !held.includes(d));
    if (held.length) notes.push(`${held.length} listed date(s) are on hold and were skipped: ${held.join(", ")}. Tick "include held dates" to recover them.`);
    if (write && dailyCollectorsBusy(started)) notes.push("Daily prices were not recovered in this run because the regular daily collection runs at this hour; start the daily phase again later.");
    else {
      const cursors = history.archives.map((a) => sortedBarCursor(a.csvPath)), reader = new SupabaseDailyDeltaReader();
      try {
        daily = await recoverDaily({ client, dates, tickers, write, deadline, log: (line) => console.log(line), save: (bars) => store.upsertBars(bars),
          existing: async (batch, wanted) => {
            const map = new Map<string, DailyBar>(), keep = (bar: DailyBar) => { const key = barKey(bar.ticker, bar.bar_date); if (wanted.has(bar.bar_date) && !map.has(key)) map.set(key, bar); };
            for (const cursor of cursors) await cursor.through(batch.at(-1)!, keep);
            await reader.eachBar(dates.at(-1)!, keep, batch);
            return map;
          } });
      } finally { for (const cursor of cursors) cursor.close(); }
      errors.push(...daily.failedBatches.map((f) => `Daily batch ${f.batch}: ${f.reason}`));
      if (daily.stopped) notes.push(`Daily recovery: ${daily.stopped}`);
      // Recovered bars go into ASTR's own daily Drive file; the owner's original file is only read.
      const base = history.archives[0]!;
      dailyArchive = await archiveDaily({ store: new (await import("../src/market-data/daily-archive-store")).SupabaseDailyArchiveStore(), drive: usable, write, workDir: `${workDir}/daily`, base: base.spec, baseCsv: async () => base.csvPath });
      errors.push(...dailyArchive.errors.map((e) => `Daily archive ${e}`));
    }
  } catch (error) { errors.push(`Daily recovery: ${failureReason(error)}`); }

  // 3. Fifteen-minute history: whole stock list, month by month, straight to Google Drive.
  if (phase !== "daily") try {
    const archiveStore = new (await import("../src/market-data/intraday-archive-store")).SupabaseIntradayArchiveStore();
    // History stops the day before ASTR's own collection begins, so no session is ever held in two files.
    const collected = [...(await archiveStore.sessionCounts()).keys(), ...(await archiveStore.archives()).filter((a) => !a.id.startsWith(HISTORY_PREFIX)).map((a) => a.first_session)].sort()[0];
    const start = arg("start") ?? INTRADAY_HISTORY_START, end = arg("end") ?? addUtcDays(collected ?? easternDate(started), -1);
    if (!DATE.test(start) || !DATE.test(end) || start > end) throw new Error("Invalid --start or --end");
    const months = arg("max-months");
    intraday = await backfillIntraday({ client, store: archiveStore, drive: usable, write, tickers, start, end, now: started, workDir: `${workDir}/intraday`, deadline, minFreeBytes: 1e9, concurrency: 6,
      ...(months ? { maxMonths: Number(months) } : write ? {} : { maxMonths: 1 }), log: (line) => console.log(line) });
    notes.push(`Fifteen-minute history covers ${start} to ${end}`);
    errors.push(...intraday.failed.map((f) => `Fifteen-minute ${f.month}: ${f.reason}`));
    if (intraday.stopped) notes.push(`Fifteen-minute recovery: ${intraday.stopped}`);
  } catch (error) { errors.push(`Fifteen-minute recovery: ${failureReason(error)}`); }

  const size = await supabaseAdmin.rpc("intraday_storage_report");
  const bytes = Number((size.data as { database_bytes?: number } | null)?.database_bytes);
  if (!size.error && Number.isFinite(bytes)) databaseBytes = bytes;
  const progressed = (intraday?.months.some((m) => m.action === "saved" || m.action === "reused") ?? false);
  await finish(write && progressed && (intraday?.remaining ?? 0) > 0);
  if (write) await recordAttempt(db, { source: "archive", trigger: process.env["ASTR_TRIGGER"] || "manual", scheduled_for: null, started_at: started.toISOString(), finished_at: new Date().toISOString(),
    status: errors.length ? "failed" : "success", mode: `historical_recovery_${phase}`, session_date: null, bars_received: (daily?.barsReturned ?? 0) + (intraday?.months.reduce((n, m) => n + m.rows, 0) ?? 0),
    bars_saved: (daily?.saved ?? 0) + (intraday?.months.filter((m) => m.action === "saved").reduce((n, m) => n + m.rows, 0) ?? 0), failure_reason: errors[0] ?? null });

  async function finish(more: boolean) {
    if (access) lines.push("### Google Drive", `- Signed in: ${access.signedIn ? "yes" : "NO"}; can create files in the archive folder: ${access.folder.canCreateFiles ? "yes" : "NO"}`,
      `- Free space before starting: ${access.freeDriveMegabytes === null ? "not reported" : `${access.freeDriveMegabytes} MB`} (minimum required ${minFreeMb} MB)`, "");
    if (daily) lines.push("### Daily bars", `- Dates re-pulled: ${daily.dates} (${daily.firstDate} to ${daily.lastDate}), ${daily.stocksScanned} of ${tickerCount()} stocks checked`,
      `- Bars returned by the provider: ${daily.barsReturned}`, `- Already held and identical: ${daily.alreadyHeld}`,
      `- Missing bars ${write ? "recovered and saved" : "found (dry run: nothing saved)"}: ${write ? daily.saved : daily.missingFound}, across ${daily.datesRecovered} date(s)`,
      `- Different from the held copy (held copy kept, nothing overwritten): ${daily.conflicts}, of which ${daily.volumeOnlyConflicts} differ only in share volume and ${daily.conflicts - daily.volumeOnlyConflicts} in price`, ...daily.conflictSamples.slice(0, 10).map((c) => `  - ${c}`),
      `- Unusable provider bars not saved: ${daily.rejected}`,
      ...(dailyArchive?.volumes ?? []).map((v) => `- Google Drive file ${v.fileName}: ${v.action}, ${v.added} record(s) added, ${v.rows} records, ${v.stocks} stocks, ${v.firstDate} to ${v.lastDate}, ${v.megabytes} MB`), "");
    if (intraday) {
      const saved = intraday.months.filter((m) => m.action !== "empty");
      lines.push("### Fifteen-minute history", `- Months in range: ${intraday.monthsInRange}; finished before this run: ${intraday.alreadyDone}; still to do after this run: ${intraday.remaining}`,
        `- Bars ${write ? "saved to Google Drive and verified" : "built and checked (dry run: nothing uploaded)"} in this run: ${saved.reduce((n, m) => n + m.rows, 0)} in ${saved.length} file(s)`,
        ...intraday.months.map((m) => `  - ${m.month}: ${m.action}, ${m.sessions} session(s), ${m.rows} bars, ${m.stocks} stocks, ${m.megabytes} MB`),
        `- Unusable provider bars not saved: ${intraday.rejectedBars}`, ...(intraday.freeDriveMegabytes === null ? [] : [`- Free space in Google Drive now: ${intraday.freeDriveMegabytes} MB`]), "");
    }
    lines.push("### Database", `- Size: ${databaseBytes === null ? "not read" : `${mb(databaseBytes)} MB`}; nothing was deleted`, "", "### Notes", ...(notes.length ? notes.map((n) => `- ${n}`) : ["- None"]), "",
      "### Errors", ...(errors.length ? errors.map((e) => `- ${e}`) : ["- None"]), "", more ? "More months remain; the next run continues from the first unfinished month." : "");
    const text = lines.join("\n");
    console.log(text);
    if (process.env["GITHUB_STEP_SUMMARY"]) await appendFile(process.env["GITHUB_STEP_SUMMARY"], `${text}\n`);
    if (process.env["GITHUB_OUTPUT"]) await appendFile(process.env["GITHUB_OUTPUT"], `remaining=${more ? "yes" : "no"}\n`);
    if (errors.length) process.exitCode = 1;
  }
  function tickerCount(): number { return tickers.length; }
}
run().catch((error) => { console.error(failureReason(error)); process.exitCode = 1; });
