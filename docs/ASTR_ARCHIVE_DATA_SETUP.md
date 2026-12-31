# ASTR archive-backed data configuration

## What is configured

The shared historical source is the owner's merged public Drive ZIP, registered in `data/market-data/archives.json`. Adding a future immutable archive means adding a registration, not changing researcher engines. All registered archives and all saved daily delta rows form one price view. Conflicting overlapping prices fail instead of silently choosing a source; identical keys collapse. No historical prices are restored to the database.

The current registration was verified with a fresh download through ASTR's actual retrieval code:

- ZIP: `a57dd002d04890dab8acae8a16fea5aa18b20b6793f8a24891f800b300ea14de`
- Extracted CSV: `2a2ee150cde505837e18fdc4adc86a231091e14022abcec4a7f8256668c37014`
- 3,693,619 rows; 2,692 tickers; 2020-07-27 through 2026-12-08.

The extracted CSV fingerprint above is the actual verified value from the uploaded ZIP and its manifest. The earlier chat's `945dc5...` CSV value was incorrect. These row counts describe the registered dataset, not a claim that every US stock or every recoverable gap is covered.

Cache: `/tmp/astr/cache/`, overridden by `ASTR_CACHE_DIR`. Every cache use verifies the CSV fingerprint and coverage. Missing/corrupt caches redownload from public Drive. A cold Drive failure stops; it never falls back to Alpaca or database history. Downloads and extraction are byte-bounded and atomically promoted only after verification. No OAuth, connector gateway, or AI runtime is used by the application.

## Researcher access

`researcher-run.ts` defaults to unified archives + database. `--csv` preserves explicit legacy offline replay; `--archive-only` runs without database reads. Both Sports replay paths use the same unified daily price source. Saved formulas, result keys, P&L and trade histories are unchanged. New bars can change a new replay; it is not valid to demand identical results on different input histories.

Examples:

```bash
bun run data:archives -- --refresh
bun run scripts/researcher-run.ts byob --end 2026-12-11 --archive-only
bun run data:daily
bun run data:holdings -- --out /tmp/astr/holdings.json
bun run data:intraday -- --backfill --holdings /tmp/astr/holdings.json
```

The first verification command uses neither database nor Alpaca. The researcher command is dry-run unless explicitly given `--write`.

## Daily collection

Daily mode starts after the later of the verified archive terminal date and the stored daily terminal date. It merges archived ticker ranges with stored ticker ranges, checks existing archived/stored keys before requesting data, and writes only genuinely absent rows. An empty daily table no longer requires restoring the history. The initial forward boundary is December 9, 2026. Exchange calendars and the settlement buffer still govern which sessions are complete. Class-share symbols `BRK-B` and `BF-B` are mapped to provider punctuation and returned to their existing archive identities.

The daily store checks a conservative byte estimate before writes. A failed save never counts as recovered coverage. The storage budget defaults to 350,000,000 bytes and cannot be raised above 450,000,000 in these collectors. A budget pause never deletes prices or research results.

## Intraday collection

The owner selected simulated held stocks across researchers, plus SPY, QQQ and DIA. Streams are unique on ticker/time, not researcher. Only five-minute bars are requested from the provider (owner decision, December 16, 2026); hourly bars are never pulled separately.

Progressive ageing, purely time-based and independent of market hours:

| Age | Kept | Graphs |
| --- | --- | --- |
| Under 90 days | five-minute bars | 1D, 1W, 1M |
| 90 days to 1 year | hourly bars built from the five-minute bars | 3M |
| 1 year and older | permanent daily record only | YTD, 1Y, ALL |

- Complete-hour rule: an hour block (UTC clock hour, so the opening half-hour forms its own block) is consolidated only when its end is 90 days old. Its stored five-minute bars become one hourly bar (first open, highest high, lowest low, last close, summed volume), the hourly bar is written and read back, and only then are the five-minute bars deleted. The deleted count must equal the consolidated count.
- A trading day's hourly bars are deleted once 4:00 PM Eastern of that day is a year old and its daily record is confirmed in `daily_bars` or the registered Drive archive. Unconfirmed days keep their hourly bars and are reported as `hourlyAwaitingDaily`; no daily price is derived or invented.
- Ageing runs on every `--write` run, including outside market hours (extra off-hours schedule), and with no new bars. A failed incoming write stops the run before any ageing.

Scheduled runs pass `--forward-only`: they collect the most recent two days of completed five-minute bars every fifteen minutes and do not backfill. A push of the collector or its workflow to the owner's `main` or `master` branch also triggers an immediate forward-only run, so a market-hours deployment does not wait for the next cron tick. Newer runs cancel superseded queued or running jobs; idempotent upserts make a restarted pull safe. Older missed sessions are pulled only by an owner-approved manual run with `--backfill` (the workflow's backfill box), which fetches the full 90-day window from a whole-hour start. Without `--forward-only`, empty storage or a missed completed session triggers that backfill automatically. Only bars inside an actual exchange session are retained and no still-forming bar is saved.

### Whole-market fifteen-minute collection (owner decision, December 17, 2026 — supersedes the five-minute pull and holdings-only scope above)

ASTR now requests **fifteen-minute** bars. Fifteen-minute bars are kept under 90 days, whole 90-day-old hours become hourly bars, and hourly bars retire at one year once the daily record is confirmed. Five-minute rows stored earlier are kept and age the same way; where an hour holds both, the fifteen-minute bars are used so volume is never counted twice.

Every run scans every stock in `intraday_universe` from the session open, whatever it scored earlier, and stores bars only for the deduplicated retained list:

- automatic, no score: BYOB, the eligible Sports universe, tracked Consumer & Entertainment names, SPY/QQQ/DIA and fresh paper holdings;
- scored: Long-Term, Short-Term, Popular and Day-2-Day through the permissive "worth a second look" thresholds in `src/market-data/retention-screen.ts`. These are separate from buy thresholds and never touch saved results.

A stock that qualifies mid-session is stored from that session's open. A stock stays on the list until 90 days pass without requalifying; leaving the list only stops new collection. There is no stock-count cap or waiting queue: every qualifier joins the deduplicated list. Research evidence determines qualification thresholds, and those thresholds determine the population—not a desired stock count or storage estimate. Current qualification thresholds remain unchanged. The 200–250 MB target is planning guidance only; the 300 MB warning and total-byte write safeguard remain separate from qualification. Removing the cap does not authorize deleting bars.

`bun run data:screen` prints each researcher's count, the new unique names it adds and the storage estimate without saving; `-- --write` refreshes the baselines and the list after the close (run by the daily workflow). Neither command deletes bars.

Scheduled runs write only the last hour for listed stocks, the whole day for a new qualifier, and the whole day once more within 45 minutes after the close. A GitHub warning is raised when intraday tables reach 300 MB; writes pause at 430,000,000 bytes total. Requires migration `0027_full_market_15m_intraday.sql`.


After daily sync, the workflow recomputes paper holding snapshots from every registered researcher/version plus Sports without touching saved results. The intraday job is self-healing: if that file is missing, incomplete, malformed or dated before the latest completed session, it logs `holdingsWarning` and collects SPY, QQQ and DIA only rather than stopping; stale holdings are never treated as current. Held stocks rejoin once the daily job produces a fresh snapshot.

Daily bars and researcher results are isolated from all intraday deletes. The legacy `sports:intraday` command delegates to the universal collector; the old private retention RPC is not used.

## Exact-date recovery and remaining review

`data:recover <ticker> <YYYY-MM-DD>` first checks unified history, then requests the exact completed stock/session from Alpaca and permanently saves recovered prices. A successful recovery receives a resolved audit entry. A provider-confirmed empty response records coverage evidence, not proof of an exchange-wide halt or delisting. Provider or save errors remain explicit; no price is fabricated.

An adapter contract supports independently validated alternatives, but **no alternative production provider is registered yet**. Compatibility requires authentic raw prices and consistent timestamps/corporate-action handling; an adjusted fallback must not silently overwrite raw IEX evidence.

The recovery utility is not yet an automatic hook in every replay's missing-bar path. The requested review of that hook and of forced simulated holds remains on the roadmap. Existing engine missing-bar rules and immutable historical P&L have deliberately not been changed by data configuration. Those changes require reviewed new run/version identities and tests distinguishing a data-forced hold from a formula decision.

## Independent deployment and continuation archive

These are portable owner-account CLI/workflow changes. The current editor is connected to Lovable Cloud, not evidence of the owner's separate external database, GitHub workflow revision or Vercel deployment. No external deployment has been verified or triggered in this turn; do not report the owner's scheduled collection as active until an actual job and destination readback prove it.

The owner's existing trusted server credentials remain server-only: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `ALPACA_LIVE_KEY_ID`, `ALPACA_LIVE_SECRET_KEY`, and Vercel's `CRON_SECRET`. Never commit credentials. A Lovable Cloud service key is not a user-accessible export credential; use only the owner's already configured independent-account secrets when deploying there.

GitHub daily backup and the existing secured Vercel daily endpoint are archive-aware. GitHub is the holding-snapshot producer; Vercel does not perform a full multi-researcher replay on every daily invocation.

Daily continuation data accumulates separately from the immutable 2020–2026 archive, including genuinely recovered older missing rows. At year end, export/merge it, manually upload to Drive, register the new immutable file, download and verify counts, keys, fingerprints and exact price readback, then authorize removal of matching stored rows. Do not delete using a date cutoff alone: recovered older bars may not exist in an earlier archive. No Drive upload or daily-price cleanup was performed by this configuration.

## Configuration verification

140 tests passed; three live database integration tests were intentionally skipped to avoid fixture writes/global legacy pruning. The latest platform check reported build OK. A fresh Drive-only retrieval verified the registered CSV, and all 13 actual researcher/version paths produced operational snapshots from that archive. Real three-month core-ETF dry runs returned 14,530 five-minute and 1,335 hourly bars. These were not saved.

Final connected Lovable Cloud inventory remained zero daily/hourly/5m rows, 48 researcher records and 96,341,139 database bytes. This is not a measurement of the owner's separate external database. No Drive upload, saved-results mutation or database-price cleanup was performed.

## Approval holds on daily collection

`data/market-data/collection-holds.json` lists session ranges the owner has not approved for collection (override path: `ASTR_COLLECTION_HOLDS_FILE`). Automatic daily and catch-up runs skip those sessions, record them as `heldSessions` in the run audit, write no bars and no gap records for them, and begin with the first completed session after the hold. An unreadable file stops collection.

To pull an approved range, run `bun run data:catch-up -- --start <first> --end <last>` (or the GitHub workflow's start/end inputs), then delete that entry from the file. Intraday collection is not affected by holds.

Verified 2026-12-15 04:46 UTC against the live database: sessions December 9, 10, 11 and 14 held, 0 bars written, `daily_bars` still empty.

No range is on hold as of December 25, 2026 (the file is an empty list).

## Market banner and Research Lab collection summaries

The shared single-line banner and ASTR header stay fixed above every research view. Research Lab repeats only Last Successful Pull, Next Scheduled Pull, Bars Pulled and Bars Qualified. Stock formulas, graph data, prices and retention rules are unchanged.

Apply `drizzle/migrations/0028_collection_status.sql` to the **same owner database** used by GitHub and Vercel before deploying the updated collectors. The connected editor database already has this migration. Only aggregate telemetry is publicly readable; only trusted collection jobs can write. Each successful intraday write/readback replaces its session totals, rather than summing overlapping scans. Bars Pulled is the deduplicated market-wide session response; Bars Qualified is the subset for the retained monitoring list. Historical/backfill and ageing-only jobs do not publish intraday success. Daily verified collection updates its own completion time without replacing intraday counts.

On Vercel, `/api/market-data/status` reads the public summary using `SUPABASE_URL` and `SUPABASE_ANON_KEY` (or `SUPABASE_PUBLISHABLE_KEY`). This is the database's publishable key, **not** its service credential. Existing server-only Alpaca credentials supply the exchange calendar. No credentials are shipped to the browser. The frontend polls the summary every minute; it does not trigger provider collection. Deployment of the changed scripts makes subsequent successful jobs update telemetry automatically. There is no new collection schedule or extra price pull.

For a portable static snapshot, run `bunx tsx scripts/collection-status-export.ts --out public/data/sync-status.json` with the existing trusted environment, then deploy the static files. The page labels this fallback with its export time; it is **not a live feed**. The editor's static preview uses this snapshot because its Python static server does not execute Vercel functions. Missing intraday audit counts display Not recorded; stored price rows alone cannot establish total market-wide bars retrieved or true job completion time.

Next Scheduled Pull uses confirmed Alpaca sessions, including holidays, DST and early closes: the next useful completed fifteen-minute interval (first at 9:45 AM ET), post-close verification ticks for up to 45 minutes intersected with the workflow UTC hours 13–21, then Vercel daily at 21:30 UTC, then GitHub daily backup at 22:30 UTC. Maintenance/ageing-only jobs are not data pulls. GitHub scheduled starts can be delayed. If calendar coverage expires, the page says Calendar unavailable rather than guessing future weekdays.

Degraded guaranteed-name fallback scans still save verified prices but do not replace whole-market telemetry. The previous full-market summary remains dated explicitly.

## Collection reliability: attempt log, after-close check and direct live status

Apply `drizzle/migrations/0029_collection_attempts.sql` to the **owner database** used by GitHub. Until it is applied, collection still runs; each run only prints a warning that its attempt was not logged.

- **Attempt log (`collection_attempts`, private, service-only).** Every fifteen-minute run, daily run and after-close check appends one row: how it was started, the scheduler tick it belongs to, actual start and finish, `success` / `failed` / `skipped`, bars received and saved, and a short failure reason. A scheduled pull with **no row** never started (the scheduler skipped it); a row with `failed` started and names why. `bun run data:attempts` (optional `--date YYYY-MM-DD`, `--limit N`) lists recent attempts and the pulls that never started. Logging is best effort and can never fail a collection.
- **After-close completeness check.** The 5:30 PM ET daily workflow ends with `data:intraday -- --write --audit`, which runs even if an earlier step failed. It re-pulls the whole finished session, stores any missing bars for the retained list (existing bars untouched, nothing deleted, list and scores unchanged), reads the stored bars back and requires every fifteen-minute interval (26 on a regular day, 14 on an early close) to have provider bars and every retained provider bar to be stored. Otherwise the step fails and the attempt is logged as `failed`; absent prices are never synthesized. `bun run data:intraday -- --audit` without `--write` is a read-only preview.
- **Direct live status.** If `/api/market-data/status` is unreachable, the page reads the public `collection_status` summary straight from the database named in `public/data/live-source.json` (`url` and `publishableKey` — the public key only; secret and service keys are refused). If those are left empty, the page falls back to the dated snapshot. The owner selected GitHub's actively filled database as the single source of truth on December 25, 2026; the static configuration now points there, not to the editor-connected database. Vercel's `SUPABASE_URL` and public-key environment variable must point to this same owner database, as must its server-only collection credentials; the API is tried before the direct fallback.
- No extra GitHub schedules were added: more triggers on the same scheduler do not remove the dependency on it. The after-close check shares the daily workflow's existing trigger.

## Fifteen-minute archive and 30-day working window (owner decision, December 24, 2026)

This supersedes the 90-day database retention and the stored hourly copies described above.

- **Database:** one rolling month (30 calendar days) of original fifteen-minute bars. Collection never deletes or consolidates anything.
- **Saturday archive** (`.github/workflows/weekly-archive.yml`, `bun run data:archive-intraday -- --write`): every finished session not yet covered is written to an immutable ZIP per month part (`bars.csv` plus `qualifications.csv`), uploaded to the owner's Google Drive, downloaded again and verified (ZIP and CSV fingerprints, row count, stock count, first and last bar, bars per trading date), then recorded in `intraday_archives`.
- **Cleanup:** only for a verified archive whose last trading date is entirely older than 30 days, whose Drive copy re-verifies, and whose database rows still match it date by date. The deleted count must equal the archived count. Anything else is reported as blocked and nothing is deleted.
- **Late bars:** a session that gains bars after it was archived is archived again as a new file; the old file is marked superseded, never edited. A database holding fewer bars than a verified archive blocks both replacement and cleanup.
- **Qualification times:** `intraday_qualifications` keeps the first time each stock qualified per session; recovered earlier bars never move it back.
- **Storage warning:** one level, 350 MB of total database size. The after-close job then runs the same archive and cleanup early; the 30-day window is never shortened. Writes still stop at 430,000,000 bytes.
- **Reading history:** `loadIntradayHistory` (`intraday-history.ts`) returns one deduplicated set for any range, downloading only the cleaned-up month parts the range overlaps (verified, cached). `graphBars` builds the view: fifteen-minute for the latest 90 days, hourly to one year, daily beyond. Neither is stored.
- **Without Drive credentials** every run is a check only: packages are built and verified locally; nothing is uploaded, recorded or deleted.

### Google Drive sign-in (OAuth only, owner decision December 24, 2026)

Google blocked service-account keys, so ASTR signs in as the owner with OAuth and nothing else. GitHub repository secrets:

| Secret | Purpose |
| --- | --- |
| `GDRIVE_CLIENT_ID`, `GDRIVE_CLIENT_SECRET`, `GDRIVE_REFRESH_TOKEN` | Sign-in. A short-lived access token is refreshed on demand and kept in memory only. |
| `GDRIVE_FOLDER_ID` | The folder every ASTR backup file is created in. |
| `GDRIVE_ARCHIVE_FILE_ID` | The original 2020–2026 file. ASTR checks it can read and update it, but only ever reads it. |

Credentials are never printed, sent to the browser or stored in the database; file and folder IDs are not printed either.

**Permanent unattended sign-in.** While the Google consent screen is in *Testing*, every refresh token expires after 7 days. Publish the consent screen (**In production**; a personal app needs no Google verification for one's own account), then create a **new** refresh token and replace the secret. A token made before publishing still expires. After that it lasts until revoked, the Google password changes, or six months without use (the weekly run prevents that).

**Permission scope.** A token with only `drive.file` can touch only files ASTR itself created, so the hand-made folder and the original archive are invisible to it. Authorise `https://www.googleapis.com/auth/drive` instead (the "unverified app" notice is expected for a personal app). The access test reports which permission the token has.

### Daily-bar backup files

- `astr_daily_bars_2020_2026_complete_updated.zip` — ASTR's own copy: every record of the original file plus every stored daily bar dated through 2026-12-31. The original is never written.
- `astr_daily_bars_from_2027-01-01.zip` — bars from January 1, 2027, extended every Saturday. When its ZIP reaches 90 MB it is closed and `astr_daily_bars_from_<next date>.zip` starts.

Each update merges in sorted order, copies existing records byte for byte, writes a bar held on both sides once, and stops if the two copies of a bar disagree. The file is replaced in place (same Drive file, previous revision kept by Drive), downloaded again and both fingerprints checked before `daily_archives` is updated; a failed check puts the previous version back. `bun run data:archives -- --indexed` downloads and verifies every indexed file. **No daily bars are deleted from the database by this backup.**

### Saturday run (`.github/workflows/weekly-archive.yml`, `bun run data:weekly-backup -- --mode <mode>`)

Starts Saturday at **7:00 AM Eastern**, year-round: 11:00 UTC Saturday in summer and 12:00 UTC Saturday in winter. A season check selects only one backup; manual runs still work. GitHub may start scheduled jobs late. Historical recovery avoids daily-database writes from 7:00–10:00 AM Eastern Saturday and 9:00 AM–noon Eastern Sunday. Already-running recovery jobs retain the version they started with.

**Audit first (December 31, 2026).** The run starts with the Saturday screening audit (`data:screen-audit`), which refills missing SIP days, saves its report and leaves one verdict per week in private storage. Until every finished week since the first audit has passed, the backup still copies but deletes nothing; the weekday 350 MB check follows the same rule. A failed audit turns the run red. Rerun one week with `bun run data:screen-audit -- --write --week YYYY-MM-DD`. Sunday's run finishes whatever is left and writes one summary to its run page and `data/research/weekend/`.

1. Checks every session of the previous trading week interval by interval and recovers missing fifteen-minute bars, then catches daily closing prices up. Held ranges stay held.
2. Proves sign-in and permissions. If this fails nothing is uploaded or deleted.
3. Updates the daily files, then archives fifteen-minute sessions and cleans up verified rows older than 30 days.
4. Writes a summary to the run page: bars recovered, records added, duplicates prevented, missing data, errors, database size against the 350 MB warning and free Drive space.

Manual runs choose a mode: `access-test` (default; sign-in, permissions and a throwaway file that is uploaded, read back, replaced, read back and deleted), `dry-run` (builds and checks everything; uploads, records and deletes nothing) or `write`. The schedule always uses `write`.

## Historical data recovery (GitHub Actions → "Historical data recovery")

Started by hand; it uses the same GitHub secrets as the weekly backup. It deletes nothing and changes no existing file. The December 9–14, 2026 hold was removed by the owner on December 25, 2026, so `collection-holds.json` is empty.

**Price basis (owner decision, December 25, 2026).** Raw, unadjusted prices are ASTR's permanent source of truth. The original 2020–2026 file is a mix (some stocks split- and dividend-adjusted, some not); it is kept untouched and labelled `mixed_legacy` in `data/market-data/archives.json`. The history reader refuses to combine files with different labels or different feeds, and working-database bars only ever continue the original file. Existing researchers still read the original file; moving a researcher to raw prices is a new formula version with its own saved run.

1. Google Drive sign-in, permissions and free space are checked first. A real run does not start without them, and it refuses to start a part whose measured size does not fit in the free space with a 1,000 MB reserve.
2. Raw daily history: every US equity Alpaca lists, active or inactive (delisted names, ETFs, OTC), with no qualification rule. One file per feed and year, `astr-daily-raw-<feed>-<year>-…zip`: `iex` (the single exchange ASTR collects live) from 2020-07-27 and `sip` (all exchanges, free for anything older than fifteen minutes) from 2020-01-02, each through the latest completed session. Each file also carries `activity.csv` (which stocks traded in which month). A file is recorded in `astr-raw-history-index.json` in the same Drive folder only after it was uploaded, downloaded again and matched. A request that fails stops that file, so a recorded file has no collection failures: a stock missing from it is one the provider answered for with no bar. Sessions with no bar for any stock are listed as needing a check.
3. Reference files, built once every year file is finished: `astr-corporate-actions-…zip` (every split, dividend, merger, spin-off and symbol change as the provider records it, one JSON line each) and `astr-universe-…zip` (every listed record with exchange, status, a security type inferred from the name, first and last raw bar per feed, and symbol changes). Alpaca publishes no listing or delisting dates, so first and last bars stand in for them.
4. Working database: sessions after the original archive ends are re-pulled for the stocks ASTR already follows; only missing bars are saved and a held bar is never replaced. `data/market-data/recovery-queue.csv` is kept as the owner's record of the audit; its older dates are covered by the raw history instead of being written into the original dataset.
5. Fifteen-minute history: from 2020-07-27 up to the day before ASTR's own collection began, one file per month (`astr-15m-history-<month>-…zip`), written straight to Google Drive and never to the database. Each month asks only for stocks with a raw daily bar that month, so it waits for that year's raw daily file.

Interrupted runs: finished files are recorded and skipped, so the next run continues with the first unfinished one. Only one recovery runs at a time. With "continue automatically" ticked the next run starts by itself only after a clean run that made progress and left work, and never beyond `max_runs` (default 3 runs of at most 240 minutes each); after that it must be started by hand again. Requests to the price provider are spaced so the regular collectors keep their share, and working-database prices are not written during the after-close collection (weekdays 4–7 PM ET) or the Saturday backup (7–10 AM ET).

**Second source.** Alpaca's consolidated feed (`sip`) is the validated free second source: Yahoo's split-adjusted closes matched it on the sampled dates. Yahoo itself has no delisted stocks and no old fifteen-minute bars, and Stooq could not be reached, so neither is used. Neither Alpaca feed has OTC prices.

### Completed storage rehearsal — December 25, 2026

Local dry run only: no Google Drive upload and no database read or write. The provider returned 33,586 asset records and 32,894 requestable symbols. These are current provider inventory counts, not proof of complete historical security coverage.

| Sample | Valid bars | Stocks with bars | Compressed size |
| --- | ---: | ---: | ---: |
| 2021 raw daily, IEX | 1,448,033 | 8,584 | 19.6 MB |
| 2021 raw daily, SIP | 1,985,528 | 8,831 | 28.4 MB |
| March 2021 fifteen-minute, IEX | 2,003,659 | 7,325 | 24 MB |

Both daily samples contain all 252 trading sessions. One unusable IEX daily bar was excluded; 64 symbols were refused by the provider. A successful empty response does not establish a delisting, non-listing, or absence of trading. The monthly sample has 23 sessions and no rejected bars. Total elapsed time for this combined rehearsal was 20 minutes 25 seconds, including installation/startup; it is not a full-recovery runtime prediction.

At these sample sizes, seven daily years on both feeds plus approximately 78 intraday months project about 2.2 GB compressed, excluding reference files and growth. This is an estimate, not a storage guarantee. The runner instead budgets 40 MB per IEX year, 80 MB per SIP year and 60 MB per intraday month, checking the remaining phase against current Drive space plus a 1 GB reserve. For a fresh complete run, that is approximately 6.5 GB including reserve. Historical intraday files go directly to Drive, not into the working database.

Recommended first execution: **Historical data recovery**, `phase=daily`, `mode=write`, `feeds=iex,sip`, `intraday_start=2020-07-27`, `max_minutes=120`, `max_runs=1`, `continue_automatically=false`, `run_number=1`. Confirm sufficient free GitHub Actions minutes and that paid overages are disabled before starting; the workflow's run cap is not an account billing limit. Re-run with the same settings to resume finished-file checkpoints. Review the actual saved-bar counts, Drive verification, reference-file completion and unresolved symbols before proceeding to `phase=intraday`.

Outstanding limits: the local rehearsal cannot confirm current Drive capacity, production-database missing-bar counts or uploaded-file verification. SIP is another feed from Alpaca, not an independent secondary provider. No independent free secondary provider is configured. Existing researchers remain on their immutable legacy inputs; these new raw archives do not silently replace their saved runs.

## Pending owner revision — Saturday missing-stock audit (December 27, 2026)

Before deleting any temporary weekly data, compare the expected full-market stock/session coverage with the data actually collected. Identify missed stocks or incomplete coverage; evaluate missed stocks against the qualification criteria of every applicable researcher using available evidence. Recover missing 15-minute data for stocks qualifying for at least one researcher; do not repull confirmed nonqualifiers. An unresolved qualification is not a confirmed nonqualification. Then retain and migrate qualifying data under the Saturday plan. This is a pending change, not current workflow behavior.
The existing Saturday run description above documents the current implementation until this revision is implemented and tested.

