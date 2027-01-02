# ASTR rebuild roadmap

## Next: all seven departments on raw daily and 15-minute data (owner, December 27, 2026)
Rules: `docs/RESEARCHER_DATA_RESOLUTION.md`.
- [x] Update the shared policy, resolved decisions, price-source rules and build status.
- [ ] Raw daily reader with corporate actions for all seven departments.
- [ ] 15-minute reader, All-Market Intraday Profit first; never mix SIP and IEX in one calculation.
- [ ] Update applicable researchers after each successful pull, separate from collection and backfills; measure running time first.
- [ ] Forecasts before entry, and the Sports holding-time profit check, as new versions.

## Current: researcher programme (owner order: universal rules, menu, individual intelligence, training, daily improvement)

- [x] Universal rules engine (`src/researchers/universal/`): holding-period profit check, peer rank as second check, validated per-stock reliability, coverage preservation, earlier-exit study, missed-move census, two qualification audits, department and lead reports. Saved versions graded; all remain Experimental (no unseen trades yet).
- [x] Menu: Home (empty), Research Lab with Top Performers and seven departments, Analyze and Settings placeholders.
- [x] Verified free price access: all-exchange history works, all-exchange live is refused rather than billed, single-exchange live works.
- [x] Rules corrected (universal-v2): win rate, profitability and predictive accuracy kept separate; likely ranges; 5 = preliminary, 30 = stronger evidence; audits at one month and three separate occasions; archiving requires added coverage.
- [x] Decisions recorded in all seven departments; forward paper trades feed the unseen results; daily review workflow added (starts after the later GitHub price sync).
- [ ] Confirm the first automatic "Daily researcher review" run in the owner's GitHub Actions (needs the owner's run log) and that it may save files to the repository.
- [ ] Give each formula explicit forecast targets so predictive accuracy can be measured (part of individual intelligence; shows "not measured" until then).
- [ ] Individual intelligence per department, then five-year chronological training on the standardized raw history (waits on the fifteen-minute recovery only for intraday inputs).

## Documentation-first review and independent deployment

- [x] Document all seven exploratory studies in `docs/ASTR_RESEARCHER_EVOLUTION.md`; distinguish saved V1 results from unverified V2 claims and retract Sports approval.
- [x] Preserve 44 available exploratory source scripts as inert evidence with input/source hashes; no raw archive or credentials committed.
- [x] Document actual storage inventory and owner-controlled GitHub/Vercel/Supabase deployment prerequisites in `docs/ASTR_DEPLOYMENT_OWNERSHIP.md`.
- [x] Verify owner's personal site at `https://markeithastr.vercel.app`: HTTP 200, all seven researcher charts and C&E history load with requests only to that host.
- [x] Add the owner's 14-test battery to every researcher's refinement; retract the first all-at-once report; document the eight-concern audit with what was and was not confirmed.
- [x] Implement, replay, independently reconcile and save six V2 candidates (new keys, V1 untouched) with V1 comparison; add them to the graph picker. All Experimental; Sports has no V2.
- [x] Package the full price history as downloadable zip and Parquet files with checksums; database unchanged.
- [ ] Follow the priority sequence below: verify researcher access to the owner's public Google Drive archive before any further archived-price deletion or missing-history correction.
- [ ] Remaining 14-test work on the real engines: weights for the five non-Spike weighted formulas, sensitivity for all but Spike V1, Sports holding/threshold sweeps, trade autopsies (tests 5–9) per researcher, and two more refinement cycles each.
- [ ] Verify deployed GitHub revision and external account ownership (requires repository/deployment account evidence); public-site checks do not establish these.
- [ ] Verify owner-controlled database destination and GitHub schedules; migrate required data/credentials safely before claiming independence.
- [ ] In owner order: Day-2-Day, Short-Term, BYOB, Long-Term, Popular, C&E, Sports: audit session-complete indicators, maturity splits and candidate definitions; at least three meaningful development cycles when data supports them, without forced profitability.
- [x] Reconcile and append V2 candidate formulas, summaries, P&L and histories; V1 stays immutable. Previously exposed validation periods are not fresh final evidence.
- [ ] Use genuinely unobserved data for final qualification; unreliable formulas remain Experimental. No live authorization.

The older Sports phases below include outstanding evidence-gated event work; saved continuous baselines do not complete those separate phases.

## Completed: shared market-data foundation

- [x] Update the master blueprint with researcher-owned holding periods and confidence/allocation-based live selection.
- [x] Step 1: Verify the `daily_bars` baseline, uniqueness key and lookup indexes.
- [x] Step 2: Add exchange-session handling and a batched Alpaca daily-bar client.
- [x] Step 3: Add per-ticker gap detection, durable gap status and bounded multi-session backfill.
- [x] Step 4: Restore and verify 3,247,828 rows across 2,417 tickers, then catch up shared daily bars.
- [x] Save the SEC EDGAR identification and TheSportsDB public key; generate the missing cron secret.
- [x] Step 5: Secured Vercel Cron plus GitHub Actions backup and manual run; both initial automated paths have passed.

## Current: Sports Researcher historical development and continuous testing

Detailed sequential plan: `docs/SPORTS_RESEARCHER_ROADMAP.md`.

- [x] Marquee calendar v2: 61 verified-date milestones imported; commercial v3 adds eight sourced observations, while historical availability remains outstanding.
- [ ] Detect the earliest reliably reconstructable start from available event, relationship, and market data; use no fixed calendar cutoff.
- [x] Phase 1: Build isolated storage for every research category, private access, category reporting, explicit cleanup commands, and a rollback-only deletion/idempotency verification matrix without touching shared daily bars or P&L. Verified all 14 categories, 13 independent deletion cases and 26 tests; no research fixtures retained.
- [ ] Phase 2 (in progress): Complete official marquee-milestone histories, point-in-time availability, dynamic ticker discovery, and time-scoped company relationships. A 15-game cap does not guarantee milestone coverage; game outcomes are not required.
  - [x] TheSportsDB starter ingestion and explicit truncation reporting.
  - [x] Reviewed history-bundle importer, cited evidence, exact-retry first-seen preservation, and shared ownership/commercial relationship typing.
  - [x] Starter: four NFL milestones, Disney/ESPN ownership observation, NFL/ESPN agreement announcement, PARA→PSKY merger-successor and MODG→CALY same-company rename. See `docs/SPORTS_HISTORY.md` for source and availability limitations.
  - [x] Real import/readback verified: 19 new records; repeat inserted zero, all 11 facts matched, and holdings/P&L remained empty.
  - [ ] Complete multi-league milestone coverage and historical information-availability evidence; starter facts are currently excluded from signal replay.
  - [x] Commercial v3: NBA, MLB, Olympics, NCAA and UFC evidence imported (5 sources + 8 observations); retry inserted zero and read-only comparison verified all 13. All 56 tests passed; storage 469,183,635 bytes; holdings/P&L remain empty. Unsupported exact UTC times were excluded; operative intervals and historical parent/ticker routing remain unverified.
  - [x] Added 12,648 authentic bars for ten reviewed research symbols with zero unresolved gaps; baseline is 3,267,628 rows across 2,426 tickers. MODG/CALY/PARA identity-coverage warnings are explicit in universe v4.
  - [ ] Expand operative commercial/ownership intervals, predecessor ticker coverage, shared SEC ingestion and price-validated universe discovery; never fix the universe at 100.
- [ ] Phase 3 (Version 0 math and inheritance done with hand-checked tests; waits on Phase 2 relationship evidence): Implement Version 0, Company Role → League → Event inheritance, and independently recommended holding horizons.
  - [x] Implement initial ATR(14) gap/touch exits and record trailing momentum separately; no universal fixed 3% stop.
  - [ ] Learn horizons by company/context. Discovered horizons are expectations, not enforced holding contracts.
- [ ] Phase 4: Chronological replay and six hand-reconciled mathematical tests pass; authentic qualifying P&L still waits on evidence-gated candidates.
  - [x] Compare own normal history, market, contemporaneous industry peers and similar non-event periods; record earnings/news confounders without claiming causation from correlation.
  - [x] Save all candidates, equal-cash multi-qualifier allocation, finite-cash rejections, realistic gap fills and stock/event P&L breakdowns; exact retries add zero.
  - [x] Real five-candidate audit appended 11 records and zero empty P&L rows; every candidate remains explicitly evidence-blocked. See `docs/SPORTS_BACKTEST.md`.
  - [ ] Verify ownership and operative exposure, run authentic qualifying P&L, and manually reconcile that real interval before the graph.
- [ ] Phase 5: Add formula evolution, permanent version history, separate precise scores, and dated ranking snapshots.
- [ ] Phase 6: Run full historical development, then add idempotent continuous after-close research and universe expansion.
- [ ] Phase 7: Audit results and review retention categories without automatically deleting anything.
- [x] Phase 8: User requested the Sports P&L-only frontend first; implement the saved-baseline view without event or price overlays.

### Continuous specialist completion

- [x] Save the approved 100-stock starter universe with non-exclusive, effective-dated multi-role support and the full tactical-to-structural horizon grid.
- [x] Add verified-before-prune held-stock intraday tables (5m/7 days and 1h/30 days), isolated from permanent daily bars.
- [x] Add hand-calculated breakout, pullback, ATR, horizon, shrinkage, curved-grade and universe tests; real retention integration passed.
- [x] Authentic daily coverage through 2026-12-08, full chronological replay and independent reconciliation (105/105 net returns recomputed; six trades checked against stored bars). Result: −57.04% net, profit factor 0.512; see `docs/SPORTS_CONTINUOUS.md`.
- [x] Saved 5,928 canonical snapshots; read-only recomputation matched all. Intraday targets are empty (no fully marked holding in the rolling windows), so zero intraday bars were pulled.
- [ ] Storage is at 494,881,939 of 500,000,000 bytes: decide how to free or bound space before further research writes (waits on a separately agreed policy; “option 1” meant the graph first, not approval of market-data cleanup).
- [x] Build the P&L-only graph from 1,418 saved daily points, with time ranges, SPY/gross toggles, drawdown, session inspection, CSV export and retained formula context.
- [x] Verify the frontend on desktop/mobile: saved return, 1Y/custom selection, session inspection, SPY/gross toggles, drawdown, formula dialog and CSV all passed with no browser errors; four baseline tests passed.

## Current execution: permanent references, graphs and sequential researchers

- [x] Add official researcher concept file before other researcher changes, with calendar checkpoints, tightened extension stops, retention and evidence gates.
- [x] Save the historical benchmark list in a private immutable database record, repository reference and accessible Holding benchmarks tab. Counts are archived prior analysis, not freshly verified probability estimates.
- [x] Export 105 existing canonical Sports investments with exact decimal prices/returns; preserve nine exclusions and original formula/run identity.
- [x] Redesign Sports view: single net P&L line, period-equity returns, eight ranges, exact dates, details with background SPY, and History tab.
- [x] Short-Term Spike V1: rules, seven tests, full replay, independent reconciliation of all 10,366 resolved trades, four permanent records saved and read back (+136.44% net, profit factor 1.095, 54 unresolved excluded). Researcher switcher added to the graph page.
- [x] Remaining five starter baselines on the shared swing engine (`src/researchers/engine.ts`, registry in `registry.ts`): each run once without tuning, independently reconciled trade by trade and curve point by curve point, four permanent records saved and read back, exported to the graph switcher.
  - [x] Consumer & Entertainment V1 (price-only, 57 stocks, 1-week checkpoint): 1,974 resolved / 9 unresolved, net −1.30%, profit factor 0.968.
  - [x] Popular V1 (dollar-volume attention proxy, 3 weeks then own finished winners): 4,031 / 39, net −6.73%, profit factor 1.064.
  - [x] Day-2-Day V1 (open→close, daily bars only): 3,517 / 0, net −93.08%, profit factor 0.911.
  - [x] BYOB V1 (15 supplied stocks, hold learned from own winners, 14-day starting value): 308 / 4, net +80.16%, profit factor 1.173.
  - [x] Long-Term V1 (unweighted trend consistency + resilience, 3 calendar months): 1,575 / 9, net +50.73%, profit factor 1.223.
- [ ] Owner review of the seven saved baselines and of two assumptions made here: BYOB's 14-calendar-day starting hold and Long-Term's unweighted two-factor score.
- [ ] Revalidate archived raw-price benchmarks for corporate actions and authentic session coverage before using them as calibration targets. They are not 50% success estimates.
- [x] Popular checkpoint settled: 3 calendar weeks initially, then adapting only from outcomes already known at each replay date.
- [ ] Short-Term Spike follow-ups for a later version: expected-net-per-session ranking, 1/2/3-session horizon comparison, calibrated stop multiples; storage after the six V2 runs is 497,126,547 of 500,000,000 bytes.
- [ ] Recover Long-Term numerical formula (missing from supplied specification); obtain point-in-time fundamental/news/attention inputs for full-formula versions. The five saved V1 runs are labelled reduced-data experiments, not full-formula results.
- [ ] New Sports rule version: adaptive checkpoint from mature prior results and stricter post-checkpoint stops; retain the existing baseline untouched.
- [x] Per completed run: save formula/input definitions, summary, daily net P&L, costs/gross context, background SPY, exact compact trade list and exclusions; independently reconcile before next researcher.
- [ ] Intraday: daily open/close can support a labeled prior-session-signal baseline, not historical within-session timing or stop order. Authentic intraday data is needed for full Day-2-Day execution claims.
- [ ] Continuous research: bounded free on-demand pulls and required rolling lookbacks; redesign current archive-refilling daily automation before cleanup.
- [ ] Cleanup (all seven runs are now saved; waits on owner approval of scope): inventory actual bytes and dependencies; preserve formulas, benchmark references, run summaries, P&L, trades and evidence limitations. Delete only confirmed raw intermediate categories and agreed market-history scope; no active-universe policy or deletion executed.

## Later rebuild stages

- [x] Other researchers' starter math, scoring, holding horizons and saved V1 results (reduced-data experiments; refinement/qualification remains above).
- [ ] Live trading with confidence eligibility, researcher-owned exits and short/long allocation safeguards.
- [x] Saved-results P&L dashboard and researcher switcher; autonomous operational/live dashboard remains future work.
- [x] BYOB standalone starter module and immutable baseline; full individualized qualification remains open.
- [ ] Entertainment/Events evidence expansion.

## Priority: archive-first history, missing-data correction and researcher graphs

Configuration approved December 14, 2026. Option B selected: use the merged public Drive ZIP and merge the continuation through year end after verification. Backend data configuration only; no interface, trading formula, saved P&L, Drive upload or archived-price deletion changes.

### Current configuration checklist
- [x] Register and freshly retrieve the uploaded merged archive; verify ZIP/CSV fingerprints and 3,693,619 rows across 2,692 tickers using ASTR's actual retrieval system, without database or Alpaca history fallback.
- [x] Add self-healing `/tmp/astr/cache/` with `ASTR_CACHE_DIR` override, extensible archive registrations, headered CSV support and strict duplicate/conflict handling.
- [x] Wire shared archive + stored daily delta access into all researcher CLI paths, including both Sports replay paths; do not restore archived rows.
- [x] Make daily collection archive-aware on empty storage, reuse archived keys, preserve class-share identities, and pause safely at the byte budget.
- [x] Configure automatic initial/missed-session catch-up and shared three-calendar-month 5m/1h collection for simulated held stocks plus SPY, QQQ and DIA; verify incoming OHLCV before isolated timestamp pruning, never after empty/failed batches.
- [x] Prepare after-close fresh paper holding snapshots for every researcher/version and Sports, plus their handoff to fifteen-minute GitHub collection jobs. Keep saved results immutable and reject stale sources.
- [x] Exercise all 13 actual researcher/version paths on the Drive-only archive and verify real three-month ETF 5m/1h downloads (14,530/1,335 bars) in dry-run mode. Owner-account automation is not established by these checks.
- [x] Start forward daily collection at the first session after the owner's approval hold (`data/market-data/collection-holds.json`); real run confirmed December 9–14 held, zero rows written.
- [ ] Pull the held December 9–14 daily sessions with an explicit `data:catch-up -- --start 2026-12-09 --end 2026-12-14`, then remove the hold entry (waits on the owner's approval).
- [ ] Verify and activate the owner's GitHub/Vercel revision, trusted account credentials and destination readback (blocked on independent-account deployment access/evidence).
- [x] Review and test multi-archive-loader compatibility and the selected merged archive: future registrations, overlapping-key conflicts, corrupt-cache repair and failed public access. Limits are documented in the configuration guide.
- [ ] Review every missing-bar recovery path and data-forced simulated hold, separately from formula decisions; introduce tested new run identities before changing existing replay rules (awaits the requested review/approval).
- [ ] Register an independently verified compatible $0 alternative price source; the exact-date utility currently checks Alpaca only and has an alternative-adapter interface, not a configured fallback.
- [ ] Export and merge the continuation through December 31, manually upload and verify Drive readback, then authorize exact-key/price cleanup; waits on future sessions and the owner's upload/approval. No date-only deletion.

Configuration and remaining limits: `docs/ASTR_ARCHIVE_DATA_SETUP.md`.

### 1. Verify Drive access and researcher continuity first
- [x] Implement the shared archive-first reader using the selected merged public archive: https://drive.google.com/file/d/1gg6egUhZDcJrS9C97reUuDfxcO92O0So/view?usp=drivesdk.
- [x] Verify the actual download, archive integrity, checksums, row counts, ticker/date coverage and readable prices; public sharing alone does not prove reliable automated access.
- [x] Read archived prices together with newly stored prices without restoring archived rows to ASTR or re-pulling them from the provider. Keep runtime access under the owner's accounts with no Lovable/AI-bot dependency.
- [ ] Verify researcher price loading and unchanged saved formulas, trades and P&L. Check daily automation so it cannot refill archived history unnecessarily.
- [ ] Recheck the database and prior deletion evidence. If delivered archived rows remain, remove only matching, verified archived prices after successful Drive readback; if already deleted, record verification rather than repeat deletion. Preserve all researcher results and unrelated records.

### 2. Audit and correct missing historical back data
- [ ] Compare archive coverage and newly stored prices against authentic exchange sessions and point-in-time ticker/listing history. Separate true gaps, non-listings, provider-confirmed empty responses and unresolved failures; do not assume previously mentioned tickers or gaps are still missing.
- [ ] Pull only verified missing history, excluding the most recent month from this historical archive phase. Establish the precise month cutoff and supported historical reach in the next chat-mode plan.
- [ ] Stage only genuinely new prices within ASTR's free storage budget, then package corrected older history for Drive without duplicating existing archived bars or inventing prices.
- [ ] Verify the corrected archive by downloading and checking it before removing any staged prices. Retain the original archive until its replacement is verified, with an audit of resolved and unresolved gaps.

### 3. Rolling recent data and a second Drive archive
- [x] Configure three calendar months of hourly and 5-minute data, alongside daily opening/closing prices. Owner confirmed scope: shared simulated held stocks plus SPY, QQQ and DIA. Prepared jobs supersede legacy Sports-only 7/30-day collection; owner deployment verification remains above.
- [x] Replace expired rolling intraday entries only after new data is verified and committed, preserving daily opening/closing values and archiving any data required for permanent retention before pruning.
- [ ] Measure actual storage use and set a safe free-tier threshold with headroom rather than waiting for writes to fail. Save older accumulated data to a second Drive archive and verify readback before freeing matching local rows; pause safely if archiving fails.
- [ ] Plan authorized Drive uploads separately from public reads: a public file link does not grant write access. Confirm a $0 owner-controlled upload method and available Drive capacity before automating rollover.

### 3b. Progressive intraday ageing (owner decision December 16, 2026)
- [x] Pull five-minute bars only; build hourly bars from whole 90-day-old hour blocks (verified before the five-minute delete) and retire hourly bars at one year once the daily record is confirmed. Tested, including the owner's 1:05 PM example.
- [x] Self-healing collection: a missing or out-of-date holdings file falls back to SPY, QQQ and DIA instead of stopping; ageing also runs off-hours and on weekends.
- [x] Scheduled runs are forward-only; no automatic past-days fill.
- [x] Confirm the owner's manual GitHub Actions run and an independent market-hours write saved today's five-minute bars.
- [ ] Confirm the deployed fifteen-minute schedule and deployment-triggered run in the owner's GitHub Actions; the workflow is configured, but external scheduled-run evidence is still required.
- [ ] Pull the missed intraday days with a manual backfill run (waits on the owner's approval).

### 3c. Whole-market fifteen-minute collection (owner decision December 17, 2026)
- [x] Pull fifteen-minute bars; scan the whole market every run; store one copy per stock for the retained list (BYOB, Sports, tracked brands, ETFs and holdings automatically; Long-Term, Short-Term, Popular and Day-2-Day through permissive thresholds separate from buy rules).
- [x] Seed the list (1,525 stocks, about 250 MB over three months) and store December 17's fifteen-minute bars as a real end-to-end write; legacy five-minute rows kept.
- [x] Raise a storage alert at 300 MB of intraday data; pause writes at 430 MB total. Nothing is deleted to make room.
- [ ] Confirm the first automatic market-open run in the owner's GitHub Actions on December 18 (needs the owner's run log or stored bars).
- [x] Remove the stock-count cap and waiting queue; keep current qualification thresholds unchanged. Research evidence determines thresholds, thresholds determine population; storage safeguards remain separate and no deletion is authorized.
- [ ] Automatic Google Drive export when the alert fires (needs the owner's Drive service-account key and folder).
- [ ] Read five-minute bars for 1D/1W/1M and hourly for 3M in the graph (part of the redesign below).

### 4. Universal researcher graph and information-panel redesign
- [ ] After the data foundation is verified, apply the supplied reference images and specification to every current and future researcher without changing trading formulas or research objectives.
- [ ] Show only researcher name, information icon, P&L percentage, selected date range, a single performance line, standard timeframes and an expandable Custom section. Hide the holding-period header, impact slider, benchmark line and other unrequested interface content.
- [ ] Inside the information panel, show the short description followed by exactly six categories: Suggested Hold Time, Average Win, Average Loss, Formula Version, Stocks Monitored and Stocks Monitoring. Derive values from verified saved records; do not invent missing counts.
- [ ] Support 1D, 1W, 1M, 3M, YTD, 1Y and ALL; Custom presets and calendar dates; newest-first date ranges with Today where appropriate; and returns calculated from starting equity, not cumulative-return subtraction.
- [ ] Match graph resolution to verified available data and the agreed retention windows. Do not fabricate intraday P&L from daily results or stock-price bars; show the highest authentic available performance resolution.
- [ ] Verify all researchers, timeframe/custom controls, information-panel calculations and desktop/mobile layout before declaring the redesign complete.

### Market banner and permanent Research Lab metrics (December 20, 2026)
- [x] Add one-line pinned scrolling banner above the permanent ASTR header and a four-metric Research Lab summary; no graph or formula changes.
- [x] Record verified successful collection completions, deduplicated intraday session totals and exchange sessions; never infer pull time from bar timestamps.
- [x] Provide an owner-hosted read-only status endpoint plus an explicitly dated portable snapshot.
- [x] Verify mobile/desktop, schedule rules, public-summary endpoint and tests (179 passed).
- [ ] Owner deployment: apply migration 0028 to the database used by GitHub/Vercel, and configure the Vercel public summary read key; verify the next automatic collector publishes new metrics. This waits on access to the owner's deployment.

### ASTR reference layout restoration
- [x] Restore original logo/colors, hamburger navigation and scroll-to-top control.
- [x] Stack independent researcher graphs, concise details and evidence-backed inline durations; preserve saved history.
- [x] Check desktop/mobile controls, chart ranges and tests (182 passed).

### Researcher rules update and weekend schedule (December 26, 2026)
- [x] Two-month formal audit beside the one-month one; joint comparison for replacement; fuller forecast scoring; Day-2-Day label.
- [x] Discovery of smaller, faster and consecutive-gain moves with per-stock learned floors and follow-through validation; daily, Saturday and Sunday reviews (266 tests; dry runs on real history).
- [ ] Owner: confirm the first automatic Daily researcher review and the first Saturday and Sunday runs in GitHub Actions (needs the run summaries).
- [ ] Give each formula an explicit pre-entry forecast (direction, size, time) so predictive accuracy can be measured.
- [ ] Each researcher's own strategies and thresholds, then the five-year chronological training on the raw-price history.

### Pending Saturday collection and retention revision (December 27, 2026)
- [x] (Built December 28 as the Saturday screening audit on SIP file storage.) Before deleting any temporary weekly data, compare the expected full-market stock/session coverage with the data actually collected. Identify missed stocks or incomplete coverage; evaluate missed stocks against the qualification criteria of every applicable researcher using available evidence. Recover missing 15-minute data for stocks qualifying for at least one researcher; do not repull confirmed nonqualifiers. An unresolved qualification is not a confirmed nonqualification. Then retain and migrate qualifying data under the Saturday plan.

### SIP and IEX hybrid, raw-price research (December 28, 2026)
- [x] Rules in the researcher document; one full-market SIP week measured (about 15 MB as files); delayed SIP, 4:30 PM reconciliation, raw daily updates and the Saturday audit built and tested.
- [x] All seven departments run on raw SIP daily history; update after each 15-minute pull (watching only).
- [ ] Owner: confirm the first SIP close reconciliation run in GitHub (needs the run summary).
- [ ] All-Market Intraday Profit version that decides entries and exits from 15-minute bars.
- [ ] Explicit forecasts, and the scaled Sports check, as new versions.

### Navy-and-gold laboratory restoration (December 29, 2026)
- [x] Restore theme and navigation; leave requested pages empty and preserve Events Calendar behavior.
- [x] Order all co-researchers using checked accuracy, evidence size and available consistency; preserve graph controls.
- [x] Refresh published evaluations without waiting for a scheduled review; preserve current graph selection.
- [x] Verify desktop/mobile, graph controls, calendar and changing evaluation evidence.

- [ ] Owner deployment: deliver each newly written evaluation snapshot to the serving site during the job, not only after its final commit. Static hosting cannot show unpublished files; needs the owner’s deployment access.

### Phase 1: reliable collection and honest results (December 30, 2026)
- [x] Researcher update no longer crashes on a full market day; failures show as failures without stopping prices.
- [x] One run follows the whole trading day, logs from its start and starts the after-close reconciliation; "already reviewed" is stated plainly.
- [ ] Owner: set up the independent timer (docs/ASTR_LIVE_TIMER.md), once this version is on Vercel.
- [ ] Confirm the first full live session (needs a trading day; next is December 31).

### Phase 2: saving, schedules and self-auditing (December 31, 2026)
- [x] Saturday runs in order: audit, back up, clean up. A missing day is refilled first; any unfinished week holds all cleanup, weekdays included.
- [x] Audit and backup log from their start; audit failures show as failures; Sunday finishes what is left and writes one summary.
- [x] Audit, Google Drive backup and cleanup now have separate visible results; a successful Drive copy is not marked failed merely because cleanup is held.
- [x] A live qualification-save failure turns the collection run red after the price-bar save has had its chance to finish.
- [x] Rehearsed on December 21-24 prices, including a missing day; nothing uploaded or deleted.
- [ ] Owner: run "Weekly Google Drive backup" in access-test mode before Saturday to confirm sign-in and free space.
- [ ] Confirm the first real Saturday (January 2, 2027) and Sunday summary (January 3, 2027).

### Phase 3: protected quotas and shared news evidence (January 1, 2027)
- [x] Private append-only quota inventory and shared article/revision/run storage.
- [x] Replace NewsAPI with verification-gated Finnhub in diagnostic and discovery.
- [x] After-successful-reconciliation news collection and Saturday lookback; shared Sports reader.
- [x] Rule tests, workflow validation and deployment instructions.
- [x] Finished one-time Sports backtest workflow is manual-start only, so editing its file cannot re-run the December 7-27 study.
- [ ] Owner deployment and actual GitHub diagnostic/news runs (requires owner account access).
- [x] Finnhub active after Alpaca News; news collected day by day so busy days and the Saturday lookback are not cut off.
- [ ] Confirm the first Saturday lookback (January 2, 2027) and the first weekday news run (January 4, 2027) in GitHub, including Finnhub's first articles.

### Phase 4: Research Researcher (steps 1–3 built January 2, 2027)
Owner design: `docs/RESEARCH_RESEARCHER.md`. Owner approved starting step 1 on January 2; split-by-source timing is confirmed (Finnhub/SEC on their own limits, Alpaca News after successful reconciliation).
- [x] Step 1: shared limit keeper for Alpaca News and Finnhub; observed or cited published limits, no automatic 30-day expiry, reserved Alpaca capacity, request ceilings and Retry-After. Owner-job verification remains open.
- [x] Step 2: resumable ranked stock queue across all seven departments, preserving full scores and guaranteed lists. Daily review writes the queue; Finnhub checkpoints successful batches privately. Owner-job verification remains open.
- [x] Step 3: SEC 8-K, 10-Q and 10-K filings with amendments (metadata and links, five requests a second) and TheSportsDB schedule and final scores (15 requests a minute, slowing when throttled). `company-evidence.yml` is manual-start.
- [ ] Owner: apply migration `0034`, then run "SEC filings and sports schedule" in check mode and once in write mode.
- [ ] Add the automatic schedule for step 3 after both owner runs pass.
- [ ] Step 4: Saturday usefulness review and archive migration, dry-run first with no deletion until owner approval.
- [ ] Step 5: point-in-time backtest retrieval across 2020–2026 prices, 2027 prices and events.
