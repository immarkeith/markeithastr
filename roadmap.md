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

- [ ] Detect the earliest reliably reconstructable start from available event, relationship, and market data; use no fixed calendar cutoff.
- [x] Phase 1: Build isolated storage for every research category, private access, category reporting, explicit cleanup commands, and a rollback-only deletion/idempotency verification matrix without touching shared daily bars or P&L. Verified all 14 categories, 13 independent deletion cases and 26 tests; no research fixtures retained.
- [ ] Phase 2 (in progress — TheSportsDB event ingestion done and verified; free tier returns at most 15 events per league-season, so a second free schedule source and sourced company relationships are next): Build free-source ingestion, historical events, dynamic ticker discovery, and time-scoped company relationships.
- [ ] Phase 3 (Version 0 math and inheritance done with hand-checked tests; waits on Phase 2 relationship evidence): Implement Version 0, Company Role → League → Event inheritance, and independently recommended holding horizons.
- [ ] Phase 4: Reconcile a small point-in-time chronological replay, including immutable daily mathematical P&L.
- [ ] Phase 5: Add formula evolution, permanent version history, separate precise scores, and dated ranking snapshots.
- [ ] Phase 6: Run full historical development, then add idempotent continuous after-close research and universe expansion.
- [ ] Phase 7: Audit results and review retention categories without automatically deleting anything.
- [ ] Phase 8: Build the P&L-only graph only when the user requests it and supplies the visual design.

## Later rebuild stages

- [ ] Other researchers' independent math, scoring, holding horizons, and mathematical result logging.
- [ ] Live trading with confidence eligibility, researcher-owned exits and short/long allocation safeguards.
- [ ] Dashboard.
- [ ] Entertainment/Events expansion and BYOB as separately verified modules.
