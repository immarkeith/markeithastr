# ASTR rebuild roadmap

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
- [ ] Sequential next-researcher implementation and tests: C&E → Popular → Day-2-Day → BYOB → Long-Term. Each requires normalized feature definitions, independent entry/exit gates, calibrated tighter extension stops and chronological validation before promotion.
- [ ] Revalidate archived raw-price benchmarks for corporate actions and authentic session coverage before using them as calibration targets. They are not 50% success estimates.
- [x] Popular checkpoint settled: 3 calendar weeks initially, then adapting only from outcomes already known at each replay date.
- [ ] Short-Term Spike follow-ups for a later version: expected-net-per-session ranking, 1/2/3-session horizon comparison, calibrated stop multiples; storage is 495,520,915 of 500,000,000 bytes, about 0.5 MB used per whole-market researcher.
- [ ] Recover Long-Term numerical formula (missing from supplied specification); obtain point-in-time fundamental/news/attention inputs or explicitly authorize reduced-data variants. Do not fabricate full-formula results from OHLCV alone.
- [ ] New Sports rule version: adaptive checkpoint from mature prior results and stricter post-checkpoint stops; retain the existing baseline untouched.
- [ ] Per completed run: save formula/input definitions, summary, daily net P&L, costs/gross context, background SPY, exact compact trade list and exclusions; independently reconcile before next researcher.
- [ ] Intraday: daily open/close can support a labeled prior-session-signal baseline, not historical within-session timing or stop order. Authentic intraday data is needed for full Day-2-Day execution claims.
- [ ] Continuous research: bounded free on-demand pulls and required rolling lookbacks; redesign current archive-refilling daily automation before cleanup.
- [ ] Cleanup only after all seven verified runs: inventory actual bytes and dependencies; preserve formulas, benchmark references, run summaries, P&L, trades and evidence limitations. Delete only confirmed raw intermediate categories and agreed market-history scope; no active-universe policy or deletion executed.

## Later rebuild stages

- [ ] Other researchers' independent math, scoring, holding horizons, and mathematical result logging.
- [ ] Live trading with confidence eligibility, researcher-owned exits and short/long allocation safeguards.
- [ ] Dashboard.
- [ ] Entertainment/Events expansion and BYOB as separately verified modules.
