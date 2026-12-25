import type { SupabaseClient } from "@supabase/supabase-js";
import { appendFile } from "node:fs/promises";
import { AlpacaMarketDataClient, type AlpacaAsset, type PriceFeed } from "../src/market-data/alpaca";
import { addUtcDays, completedSessions, easternDate } from "../src/market-data/calendar";
import { failureReason, recordAttempt } from "../src/market-data/collection-attempts";
import { archiveDaily, type DailyArchiveReport } from "../src/market-data/daily-archive";
import { recoverDaily, sortedBarCursor, type DailyRecoveryReport } from "../src/market-data/daily-recovery";
import { checkDriveAccess, driveFromEnv, type DriveAccessReport } from "../src/market-data/drive-client";
import { CORE_MARKET_TICKERS } from "../src/market-data/intraday";
import type { ArchiveRecord } from "../src/market-data/intraday-archive";
import { backfillIntraday, HISTORY_PREFIX, type BackfillReport } from "../src/market-data/intraday-backfill";
import { driveManifest, localManifest, rawZip, readActivity, REQUESTABLE, runRawHistory, type RawRunReport } from "../src/market-data/raw-history";
import { barKey, type DailyBar } from "../src/market-data/types";

type Phase = "all" | "daily" | "intraday";
function arg(name: string): string | undefined { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : undefined; }
const flag = (name: string) => process.argv.includes(`--${name}`);
const need = (name: string) => { const value = process.env[name]; if (!value) throw new Error(`Missing required setting: ${name}`); return value; };
const mb = (bytes: number) => Math.round(bytes / 1e6);
const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** The single-exchange feed ASTR collects live starts here; the consolidated tape is free further back and covers the sessions before it. */
const IEX_START = "2020-07-27", SIP_START = "2020-01-02";
/** Measured Dec 2026 on whole-market months and years (see docs): used only to refuse a run that would not fit in the free Drive space. */
export const EST_MB = { intradayMonth: 60, dailyYear: { iex: 40, sip: 80 } };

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
 * Historical recovery, in order: check Google Drive sign-in, permissions and free space; build the raw-price daily history for
 * every US equity the provider lists (one verified Drive file per feed and year), with the corporate-action and stock-list files;
 * fill gaps in the working database after the original archive ends; then recover original fifteen-minute bars month by month
 * straight into verified Drive files. Nothing is deleted, no existing file is changed, and every step can be run again.
 */
async function run() {
  const started = new Date(), phase = (arg("phase") ?? "all") as Phase, mode = arg("mode") ?? "dry-run", workDir = arg("work-dir") ?? "/tmp/astr/historical-recovery";
  if (!["all", "daily", "intraday"].includes(phase)) throw new Error("Use --phase all, daily or intraday");
  if (!["dry-run", "write"].includes(mode)) throw new Error("Use --mode dry-run or write");
  const write = mode === "write", maxMinutes = Number(arg("max-minutes") ?? 240), useDatabase = !flag("no-database");
  if (!Number.isFinite(maxMinutes) || maxMinutes < 5) throw new Error("Invalid --max-minutes");
  if (write && !useDatabase) throw new Error("--no-database is for measurement runs only");
  const feeds = (arg("feeds") ?? "iex,sip").split(",").filter(Boolean) as PriceFeed[];
  if (!feeds.length || feeds.some((f) => f !== "iex" && f !== "sip")) throw new Error("Use --feeds iex, sip or iex,sip");
  const years = arg("years")?.split(",").filter(Boolean), intradayStart = arg("start") ?? IEX_START;
  if (!DATE.test(intradayStart) || intradayStart < IEX_START) throw new Error(`--start must be a date on or after ${IEX_START}`);
  const deadline = started.getTime() + maxMinutes * 60_000, cacheDir = `${workDir}/raw`;
  const errors: string[] = [], notes: string[] = [], lines: string[] = [`## ASTR historical recovery — ${phase}, ${mode}`, ""];
  let access: DriveAccessReport | null = null, raw: RawRunReport | null = null, daily: DailyRecoveryReport | null = null, dailyArchive: DailyArchiveReport | null = null, intraday: BackfillReport | null = null,
    databaseBytes: number | null = null, assets: AlpacaAsset[] = [];

  // 1. Google Drive first: sign-in, permissions and free space. A real run does not begin without it.
  const drive = driveFromEnv();
  if (drive) {
    access = await checkDriveAccess(drive, { archiveFileId: process.env["GDRIVE_ARCHIVE_FILE_ID"], folderId: process.env["GDRIVE_FOLDER_ID"], temporaryFile: false, workDir: `${workDir}/access` });
    if (!access.ok) errors.push(...access.problems.map((p) => `Google Drive: ${p}`));
  } else if (write) errors.push("Google Drive sign-in is not configured, so the recovery did not start");
  else notes.push("Google Drive sign-in is not configured here, so files were only built and checked locally");
  const usable = drive && access?.ok && !errors.length ? drive : null;
  if (write && !usable) { await finish(false); return; }

  const client = new AlpacaMarketDataClient({ keyId: need("ALPACA_LIVE_KEY_ID"), secretKey: need("ALPACA_LIVE_SECRET_KEY"), tradingBaseUrl: process.env["ALPACA_LIVE_ENDPOINT"] || "https://api.alpaca.markets", fetchImpl: paced() });
  const today = easternDate(started);
  const sessions = completedSessions(await client.getCalendar(SIP_START, today), started).map((s) => s.date);
  const manifestStore = write ? driveManifest(usable!, `${workDir}/index`) : localManifest(`${workDir}/raw-index.json`);
  if (!write) await (await import("node:fs/promises")).mkdir(workDir, { recursive: true });

  // 2. Raw-price daily history for every listed US equity, trading today or not; no qualification rule applies here.
  if (phase !== "intraday") try {
    assets = [...await client.getAssets("active"), ...await client.getAssets("inactive")];
    const plan = feeds.map((feed) => ({ feed, start: feed === "sip" ? SIP_START : IEX_START }));
    if (write && usable) {
      const free = await usable.freeBytes(), done = await manifestStore.load();
      const needMb = plan.reduce((sum, p) => sum + [...new Set(sessions.filter((s) => s >= p.start).map((s) => s.slice(0, 4)))].filter((y) => !done.daily[`${p.feed}-${y}`]).length * EST_MB.dailyYear[p.feed], 0);
      if (free !== null && free < (needMb + 1000) * 1e6) throw new Error(`Google Drive has ${mb(free)} MB free; the raw daily history needs about ${needMb} MB plus a 1,000 MB reserve. Nothing was uploaded; this needs your approval or more space`);
    }
    raw = await runRawHistory({ client, manifest: manifestStore, drive: usable, write, feeds: plan, sessions, assets, cacheDir, deadline, minFreeBytes: 1e9, concurrency: 6,
      ...(years ? { years } : write ? {} : { years: [sessions.at(-1)!.slice(0, 4)] }), log: (line) => console.log(line) });
    errors.push(...raw.failed.map((f) => `Raw daily ${f.key}: ${f.reason}`));
    if (raw.stopped) notes.push(`Raw daily history: ${raw.stopped}`);
    for (const f of raw.files) if (f.missingSessions.length) notes.push(`Raw daily ${f.key}: the provider returned no bar for any stock on ${f.missingSessions.join(", ")}; these sessions need checking`);
  } catch (error) { errors.push(`Raw daily history: ${failureReason(error)}`); }

  const { supabaseAdmin } = useDatabase ? (need("SUPABASE_URL"), await import("../src/integrations/supabase/client.server")) : { supabaseAdmin: null };
  const db = supabaseAdmin as unknown as SupabaseClient | null;

  // 3. Working database: sessions after the original archive ends, for the stocks ASTR already follows. Only missing bars are saved.
  if (phase !== "intraday" && useDatabase && !years) try {
    const [{ openHistory }, { SupabaseMarketDataStore }, { SupabaseDailyDeltaReader }, { IntradayUniverseStore }] = await Promise.all([import("../src/market-data/history"), import("../src/market-data/supabase-store"),
      import("../src/market-data/history-store"), import("../src/market-data/intraday-universe-store")]);
    const history = await openHistory({ includeDatabase: false }), store = new SupabaseMarketDataStore(), base = history.archives[0]!;
    const tickers = [...new Set([...history.ranges.map((r) => r.ticker), ...(await store.getTickerRanges()).map((r) => r.ticker), ...(await new IntradayUniverseStore().readAll()).map((r) => r.ticker), ...CORE_MARKET_TICKERS])].sort();
    const dates = sessions.filter((d) => d > base.spec.lastDate);
    if (!dates.length) notes.push("Working database: no completed session after the original archive");
    else if (write && dailyCollectorsBusy(started)) notes.push("Working-database gaps were not filled in this run because the regular daily collection runs at this hour; start the daily phase again later.");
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
      errors.push(...daily.failedBatches.map((f) => `Working-database batch ${f.batch}: ${f.reason}`));
      if (daily.stopped) notes.push(`Working database: ${daily.stopped}`);
      dailyArchive = await archiveDaily({ store: new (await import("../src/market-data/daily-archive-store")).SupabaseDailyArchiveStore(), drive: usable, write, workDir: `${workDir}/daily`, base: base.spec, baseCsv: async () => base.csvPath });
      errors.push(...dailyArchive.errors.map((e) => `Daily backup file ${e}`));
    }
  } catch (error) { errors.push(`Working database: ${failureReason(error)}`); }

  // 4. Fifteen-minute history: every stock that traded in the month, month by month, straight to Google Drive.
  if (phase !== "daily") try {
    const manifest = await manifestStore.load();
    const archiveStore = useDatabase ? new (await import("../src/market-data/intraday-archive-store")).SupabaseIntradayArchiveStore()
      : { archives: async (): Promise<ArchiveRecord[]> => [], saveArchive: async () => { throw new Error("No database in a measurement run"); }, sessionCounts: async () => new Map<string, number>() };
    // History stops the day before ASTR's own collection begins, so no session is ever held in two files.
    const collected = [...(await archiveStore.sessionCounts()).keys(), ...(await archiveStore.archives()).filter((a) => !a.id.startsWith(HISTORY_PREFIX)).map((a) => a.first_session)].sort()[0];
    const end = arg("end") ?? addUtcDays(collected ?? today, -1);
    if (!DATE.test(end) || intradayStart > end) throw new Error("Invalid --start or --end");
    // A month asks only for stocks with a daily bar on the same feed that month, so the raw daily year must be finished first.
    const wantedYears = [...new Set(sessions.filter((s) => s >= intradayStart && s <= end).map((s) => s.slice(0, 4)))];
    const ready = wantedYears.filter((y) => { const e = manifest.daily[`iex-${y}`]; return e && e.rangeEnd >= (sessions.filter((s) => s.startsWith(y) && s <= end).at(-1) ?? ""); });
    if (!ready.length) notes.push("Fifteen-minute history waits until the raw daily history for those years is finished");
    else {
      const lastReady = sessions.filter((s) => ready.includes(s.slice(0, 4)) && s <= end).at(-1)!, firstReady = sessions.filter((s) => ready.includes(s.slice(0, 4)) && s >= intradayStart)[0]!;
      const active = new Map<string, Map<string, string[]>>();
      const tickersFor = async (month: string) => {
        const year = month.slice(0, 4);
        if (!active.has(year)) {
          const byMonth = new Map<string, string[]>();
          for (const a of await readActivity(await rawZip(manifest.daily[`iex-${year}`]!, cacheDir, usable))) byMonth.set(a.month, [...(byMonth.get(a.month) ?? []), a.ticker]);
          active.set(year, byMonth);
        }
        return active.get(year)!.get(month) ?? [];
      };
      const monthsLeft = new Set(sessions.filter((s) => s >= firstReady && s <= lastReady).map((s) => s.slice(0, 7))).size - (await archiveStore.archives()).filter((a) => a.id.startsWith(HISTORY_PREFIX) && a.status !== "superseded").length;
      const free = write && usable ? await usable.freeBytes() : null, needMb = Math.max(0, monthsLeft) * EST_MB.intradayMonth;
      if (free !== null && free < (needMb + 1000) * 1e6) throw new Error(`Google Drive has ${mb(free)} MB free; the remaining fifteen-minute history needs about ${needMb} MB plus a 1,000 MB reserve. Nothing was uploaded; this needs your approval, more space, or a later start date`);
      const months = arg("max-months");
      intraday = await backfillIntraday({ client, store: archiveStore, drive: usable, write, tickers: [], tickersFor, start: firstReady, end: lastReady, now: started, workDir: `${workDir}/intraday`, deadline, minFreeBytes: 1e9, concurrency: 6,
        ...(months ? { maxMonths: Number(months) } : write ? {} : { maxMonths: 1 }), log: (line) => console.log(line) });
      notes.push(`Fifteen-minute history covers ${firstReady} to ${lastReady}${ready.length < wantedYears.length ? "; later years wait for their raw daily history" : ""}`);
      errors.push(...intraday.failed.map((f) => `Fifteen-minute ${f.month}: ${f.reason}`));
      if (intraday.stopped) notes.push(`Fifteen-minute recovery: ${intraday.stopped}`);
      for (const m of intraday.months) if (m.missingSessions.length && m.action !== "empty") notes.push(`Fifteen-minute ${m.month}: the provider returned no bar for any stock on ${m.missingSessions.join(", ")}; these sessions need checking`);
    }
  } catch (error) { errors.push(`Fifteen-minute recovery: ${failureReason(error)}`); }

  if (supabaseAdmin) {
    const size = await supabaseAdmin.rpc("intraday_storage_report");
    const bytes = Number((size.data as { database_bytes?: number } | null)?.database_bytes);
    if (!size.error && Number.isFinite(bytes)) databaseBytes = bytes;
  }
  const progressed = (raw?.files.some((f) => f.action === "saved" || f.action === "reused") ?? false) || (intraday?.months.some((m) => m.action === "saved" || m.action === "reused") ?? false);
  const left = (raw?.remaining ?? 0) + (intraday?.remaining ?? 0) + (phase !== "daily" && !intraday ? 1 : 0);
  await finish(write && progressed && left > 0 && !errors.length);
  if (write && db) await recordAttempt(db, { source: "archive", trigger: process.env["ASTR_TRIGGER"] || "manual", scheduled_for: null, started_at: started.toISOString(), finished_at: new Date().toISOString(),
    status: errors.length ? "failed" : "success", mode: `historical_recovery_${phase}`, session_date: null,
    bars_received: (raw?.files.filter((f) => f.action !== "current").reduce((n, f) => n + f.rows, 0) ?? 0) + (daily?.barsReturned ?? 0) + (intraday?.months.reduce((n, m) => n + m.rows, 0) ?? 0),
    bars_saved: (raw?.files.filter((f) => f.action === "saved").reduce((n, f) => n + f.rows, 0) ?? 0) + (daily?.saved ?? 0) + (intraday?.months.filter((m) => m.action === "saved").reduce((n, m) => n + m.rows, 0) ?? 0), failure_reason: errors[0] ?? null });

  async function finish(more: boolean) {
    if (access) lines.push("### Google Drive", `- Signed in: ${access.signedIn ? "yes" : "NO"}; can create files in the archive folder: ${access.folder.canCreateFiles ? "yes" : "NO"}`,
      `- Free space before starting: ${access.freeDriveMegabytes === null ? "not reported" : `${access.freeDriveMegabytes} MB`}`, "");
    if (raw) {
      const built = raw.files.filter((f) => f.action !== "current");
      lines.push("### Raw-price daily history (unadjusted; splits and dividends are in the separate corporate-action file)",
        `- Stocks listed by the provider: ${assets.length} records, ${new Set(assets.map((a) => a.symbol).filter((t) => REQUESTABLE.test(t))).size} symbols that can be priced (trading today or not)`,
        `- Files ${write ? "saved to Google Drive and verified" : "built and checked (dry run: nothing uploaded)"} in this run: ${built.length}, ${built.reduce((n, f) => n + f.rows, 0)} bars; still to do: ${raw.remaining}`,
        ...raw.files.map((f) => `  - ${f.key}: ${f.action}, ${f.rows} bars, ${f.stocks} stocks with bars, ${f.firstDate} to ${f.lastDate}, ${f.megabytes} MB; ${f.sessionsExpected - f.missingSessions.length} of ${f.sessionsExpected} sessions present; ` +
          `${f.stocksWithoutBars} of ${f.stocksRequested} stocks had no bar (provider answered, nothing traded on this feed or not listed then)${f.rejected ? `; ${f.rejected} unusable bars not saved` : ""}${f.refusedSymbols ? `; ${f.refusedSymbols} symbols refused by the provider` : ""}`),
        `- Corporate actions and stock list: ${raw.reference.action}${raw.reference.action === "waiting" ? " (built once every year file is finished)" : `, ${raw.reference.symbols} stock records, ${Object.entries(raw.reference.corporateActions).map(([k, n]) => `${n} ${k.replace(/_/g, " ")}`).join(", ")}, ${raw.reference.megabytes} MB`}`, "");
    }
    if (daily) lines.push("### Working database (sessions after the original archive)", `- Dates re-pulled: ${daily.dates} (${daily.firstDate} to ${daily.lastDate}), ${daily.stocksScanned} stocks checked`,
      `- Bars returned by the provider: ${daily.barsReturned}`, `- Already held and identical: ${daily.alreadyHeld}`,
      `- Missing bars ${write ? "recovered and saved" : "found (dry run: nothing saved)"}: ${write ? daily.saved : daily.missingFound}, across ${daily.datesRecovered} date(s)`,
      `- Different from the held copy (held copy kept, nothing overwritten): ${daily.conflicts}, of which ${daily.volumeOnlyConflicts} differ only in share volume and ${daily.conflicts - daily.volumeOnlyConflicts} in price`, ...daily.conflictSamples.slice(0, 10).map((c) => `  - ${c}`),
      `- Unusable provider bars not saved: ${daily.rejected}`,
      ...(dailyArchive?.volumes ?? []).map((v) => `- Google Drive file ${v.fileName}: ${v.action}, ${v.added} record(s) added, ${v.rows} records, ${v.stocks} stocks, ${v.firstDate} to ${v.lastDate}, ${v.megabytes} MB`), "");
    if (intraday) {
      const saved = intraday.months.filter((m) => m.action !== "empty");
      lines.push("### Fifteen-minute history", `- Months in range: ${intraday.monthsInRange}; finished before this run: ${intraday.alreadyDone}; still to do after this run: ${intraday.remaining}`,
        `- Bars ${write ? "saved to Google Drive and verified" : "built and checked (dry run: nothing uploaded)"} in this run: ${saved.reduce((n, m) => n + m.rows, 0)} in ${saved.length} file(s)`,
        ...intraday.months.map((m) => `  - ${m.month}: ${m.action}, ${m.sessions} session(s), ${m.rows} bars, ${m.stocks} of ${m.stocksRequested} stocks, ${m.megabytes} MB`),
        `- Unusable provider bars not saved: ${intraday.rejectedBars}`, ...(intraday.freeDriveMegabytes === null ? [] : [`- Free space in Google Drive now: ${intraday.freeDriveMegabytes} MB`]), "");
    }
    lines.push("### Database", `- Size: ${databaseBytes === null ? "not read" : `${mb(databaseBytes)} MB`}; nothing was deleted`, "", "### Notes", ...(notes.length ? notes.map((n) => `- ${n}`) : ["- None"]), "",
      "### Errors", ...(errors.length ? errors.map((e) => `- ${e}`) : ["- None"]), "", more ? "More remains; the next run continues from the first unfinished file." : "");
    const text = lines.join("\n");
    console.log(text);
    if (process.env["GITHUB_STEP_SUMMARY"]) await appendFile(process.env["GITHUB_STEP_SUMMARY"], `${text}\n`);
    if (process.env["GITHUB_OUTPUT"]) await appendFile(process.env["GITHUB_OUTPUT"], `remaining=${more ? "yes" : "no"}\n`);
    if (errors.length) process.exitCode = 1;
  }
}
run().catch((error) => { console.error(failureReason(error)); process.exitCode = 1; });
