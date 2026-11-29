# ASTR Master Completion Roadmap

## Nov 29 — Formula evolution Phase 2, first implementation batch
- [x] Implement pure chronological session splitter, separate holdout, maximum-horizon purge, label cutoff guards and T-1 feature slices.
- [x] Implement seven independent bounded V0 proposal generators, all existing holding horizons, semantic deduplication and deterministic resume.
- [x] Document explicit conflicts in the preceding plan and preserve stricter existing safeguards; update the logic checklist without changing operations.
- [ ] Run targeted Phase 1/2 rule tests and confirm automatic app checks before closing this batch.

Next batch (not part of this first preparation delivery): authentic-history adapter, cash-aware simulator, sealed validation, scorecards and retained experiment results. Historical discovery and continuous scheduling remain inactive.

## Nov 28 — Formula evolution Phase 1 (approved)
- [x] Inspect and preserve authentic seed formulas for all seven independent paper lanes; optional experiment gates and illustrative holding lengths are not mislabeled as seed defaults.
- [x] Add immutable benchmarks, separate champion pointers, candidate/archive evidence and seasonal evidence storage with private access and atomic lifecycle safeguards.
- [x] Add validated domain contracts and server-only lifecycle helpers; keep discovery, promotion automation, schedules and existing research/trading disconnected.
- [x] Verify database lifecycle invariants with rolled-back candidates/promotions; 230 rule/regression tests pass, seven benchmark/champion reads pass, automatic build OK.
- [ ] Separate Vercel production installation/readback awaits access to that database; deployment instructions and the combined migration are prepared. Phase 2 discovery and actual formula-performance evidence are not started.

## Nov 28 — Approved X01–X08 answer key (X09 held)
- [x] Align paper assignment choices with operating lanes; preserve live-buy permissions and legacy records.
- [x] Add 180-session evaluations and additive historical outcome catch-up without rewriting picks or final outcomes.
- [x] Share authentic session foundations without percentage gates; preserve independent formulas, warm-up and books.
- [ ] Source/tests complete: actual exchange-hour hook and unchanged snapshot verified; production every-five-minute schedule/delivery awaits scheduler access and confirmed free budget.
- [ ] Source/tests/UI complete: shared DST timestamps, authoritative calendar and local displays; independent production deployment/open-session delivery unverified.
- [ ] Bounded authenticated monitoring and optional sequential server runner prepared/read-only verified; activation blocked by always-on-server answer, free budget and production scheduler access.
- [x] Run targeted rules/regressions, verify the accessible UI, and annotate exact checklist completion and blockers.

## Nov 27 — Logic and operations audit
- [x] Inspect existing operations, formulas, researchers, execution, schedules and dependencies without running or changing them; generated `docs/astr-logic-checklist.md` with 472 unique items, 12 categories, 25 named conflict findings, source evidence and verification limits.
- [x] Use blank = keep, C = change, and R or D = delete; all decision fields verified blank. Discussion plus explicit authorization is required before any rebuild or operational change; no application, data or job changes made.

## Nov 27 — Marked app cleanup
- [x] Hide all three screenshot sections (researcher agreements/disagreements, future capital planning, market regime matrix) without stopping research or changing graphs. Existing views remain mounted; hidden sections and retained Lab controls verified on phone and desktop; build OK.
- [x] Apply H13 and L13 marked M: hide Home footer and Lab page help without changing trading, research, saved data, graphs or unmarked items. Verified hidden text and retained controls behind the existing passcode on phone and desktop; build OK.

Status: Phase A in progress (researcher logic & graphs are the current priority).
Current work: finish Phase A only; stop for operator review before Phase B. Production evidence and unresolved historical-source gaps must remain unchecked until verified.
Nov 26 verification: 4,676 saved points match the accessible ledger, but each lane has an unreconciled Nov 16 engine-transition return. Historical ledger rows are preserved; unverified appends are blocked. Vercel renders seven cards but still serves Oct 19 records. Phase A is **not certified complete**.

## Phase A / Step 1: Research Lab Snapshot & Continuous Ledger Unification
- [x] Connect the saved Lab snapshot and all seven researcher cards to the canonical `researcher_daily_ledger`, rather than the legacy trade-reconstruction curves. (Nov 26: snapshot now stores 668 ledger sessions per researcher, 2024-03-28 → 2026-11-24.)
- [x] (This project's database: ledger read paged to avoid timeouts; 7 new sessions appended through Nov 24. Production database still to do.) Verify the recorded 661-session history per researcher, then append missing completed sessions through the latest available market day on the production database. Treat dates and row counts as verification inputs, not proof of current coverage.
- [ ] Reconcile displayed dates, returns and every plotted point with the saved ledger. Point/source reconciliation passed for 4,676 accessible points; seven Nov 16 book-continuity transitions remain blocked pending provenance-based repair. Existing daily/weekly intervals, range rebasing and designs are preserved.
- [ ] Replace misleading legacy coverage messages with ledger-based coverage checks; source guards, non-reversed empty ranges and continuity warnings are implemented and verified locally. Production deployment and genuine evidence-gap resolution remain open.
- [ ] Verify full tracked-universe ingestion, including SPY, using paginated/distinct ticker discovery and non-destructive bar upserts. Nov 25 download: 2,417 requested cached symbols, 2,347 valid returned bars, zero invalid; existing rows preserved. Production ingestion and the 70 absent-symbol explanations remain unverified. Missing exact-session marks stay pending without invented P&L.
- [ ] Make scheduled research updates incremental: complete resume checkpoints, no-change receipts, missing-selection feature slicing and persisted stage timing/failure records are implemented; 198 tests pass. Production one-session performance, bounded large catch-ups and overlap certification remain open. Ledger continuation is blocked by the Nov 16 continuity defect; do not bypass it to meet the under-15-second goal.
- [ ] Preserve immutable selections, separate forward evaluations and strategy records; enforce selection/entry/exit timestamps, 200 preceding sessions for SMA200 and 252-session percentile warm-up where required.
- [ ] Verify point-in-time eligibility, historical IPO dates and delisted/inactive symbols against free source evidence. Apply the shared 80% comparable-universe start gate; do not present a cached shortlist as the full market or claim survivorship-free coverage without evidence.
- [ ] Confirm GitHub's canonical revision reaches Vercel and verify production curves, metrics, latest session and the first scheduled refresh on desktop and iPhone.

- [ ] Audit each researcher's scoring filters so picks stay distinct and philosophy-aligned, and confirm multi-horizon outcomes feed the cards.

## Phase B / Step 2: AI Engineer Perfection & Queue Management
- [ ] Keep every Engineer reply for a request inside the same conversation thread.
- [ ] Make review cards explain why Approve is disabled (e.g. scope authorization pending) and offer one-tap approval once checks pass.
- [ ] Diagnose the reported Engineer errors using task logs, configuration, runner dispatch and provider responses before deciding repairs.
- [ ] Add a **Delete** button to queued task cards, with confirmation, so accidental or stuck queued requests can be cleared. Preserve audit history; active tasks must be safely cancelled before dismissal, never silently deleted while running.
- [ ] Show clear GitHub runner connection/dispatch status, including queue-only mode and actionable failure reasons.
- [ ] Distinguish informational questions from code-change instructions so conversational requests do not become unrunnable locked tasks.
- [ ] Verify existing GitHub repository/token configuration, Actions workflow and required secrets; repair only missing or incorrect setup without exposing credentials.
- [ ] Verify the configured $0 AI provider/model, including empty replies, rate limits, retry limits and accurate error messages.
- [ ] Exercise queue → scope approval when required → dispatch → lease → patch → independent verification → exact-commit approval → merge → observed Vercel deployment.
- [ ] Verify cancellation, stalled-task recovery, checkpoint recovery and firewall protections. Nothing merges without approval of the exact independently verified commit; no live credentials, trading changes or automatic database migrations.
- [ ] Confirm Engineer and queue controls work on production desktop and iPhone.

## Phase C / Step 3: Central Calibration Layer & Adaptive Capital Allocation (Former Phase G)
- [ ] Collect independent candidate setups and learned holding horizons from the seven specialists.
- [ ] Build six-pillar calibration using historical hit rate, regime fit, setup quality, reward/drawdown asymmetry, whipsaw penalty and capital-turnaround efficiency.
- [ ] Validate dynamic specialist weighting and earned capital-access ceilings using untouched out-of-sample evidence.
- [ ] Apply a calibrated confidence threshold: recommend **Protect 100% Cash** ($0 allocation) when no setup qualifies.
- [ ] Route 1–3-session holdings to the Short-Term pool and 4+ sessions to the Long-Term pool, with confidence-based sizing constrained by approved ceilings and settlement rules.
- [ ] Show the Daily Confidence Matrix and regime recommendations on Home and Research Lab.
- [ ] Validate in isolated paper/advisory mode first. Any production formula, allocation or live-decision integration requires separate explicit approval; this roadmap does not authorize live changes.

## Phase D / Step 4: Autonomous Entertainment & Events Researcher (Former Phase H)
- [ ] Maintain a strictly research-only hypothesis ledger with zero authority over production formulas, live decisions, holding horizons or broker orders.
- [ ] Connect $0 public event feeds, sports/entertainment calendars, official announcements, Wikidata and relevant SEC filings through a source registry with health checks and free fallbacks.
- [ ] Build revalidatable time-scoped entity relationships using `entity_a`, `entity_b`, `relationship_type`, `valid_from` and `valid_to`.
- [ ] Corroborate relationships across multiple sources; do not rely exclusively on SEC 8-Ks or assume cached relationships are permanent.
- [ ] Add Research Lab views for events, evidence, relationship pathways, hypotheses and historical comparable outcomes.
- [ ] Show relevant searched-ticker event filings on Analyze.
- [ ] Verify historical timestamps, source provenance and research isolation on desktop and iPhone.

## Phase E / Step 5: Grand Codebase Cleanup & System Sign-Off (Former Phase I)
- [ ] Inventory the full system as KEEP, MERGE, REVIEW or DELETE, reconciling implemented features and remaining prerequisites against the system manual and earlier certification notes.
- [ ] Consolidate redundant prototypes, temporary scripts and superseded builders only after their replacements are verified; preserve behavior, historical records and audit evidence. No database purge or schema change is authorized by cleanup.
- [ ] Resolve remaining production evidence gaps: actual scheduled audit firing, paper-session settlement/readback, historical source/corporate-action evidence and untouched BYOB holdout qualification. Unavailable evidence remains explicitly blocked, not marked complete.
- [ ] Confirm ASTR operates using only GitHub as canonical source, Vercel as production host, the existing database and the AI provider, with no Lovable/Replit/Base44/Bolt runtime dependency and no paid integrations.
- [ ] Complete clean typechecking, automated rule/regression tests, production runtime checks and desktop/iPhone verification for all critical workflows.
- [ ] Keep any real-money end-to-end exercise separate and blocked unless explicitly authorized; never use live orders merely to certify research or Engineer features.
- [ ] Publish final certification documenting verified results, deployed revision, scheduled-run evidence and any unresolved external blockers. Mark ASTR complete only when all agreed scope is verified or an exception is explicitly accepted.

## Nov 26 — Option 1 continuous replay (done)
- [x] Backfilled daily prices for all 2,417 stocks from July 2020 (3.2M rows, upsert-only)
- [x] Archived old 4,676 ledger rows (research_runs kind `ledger_archive`) and replayed all 7 researchers from 2021-06-01 under one engine: 1,378 sessions each, 0 continuity errors, snapshot matches
- [x] Nightly pipeline completes end-to-end (ledger → picks → history → Lab graph)
- [ ] Deploy to Vercel and confirm the live site shows the new curves (needs push + Vercel env check)

## Nov 26 — Production research replay automation
- [x] Add a manually confirmed GitHub Actions workflow using the verified 2,417-stock manifest, existing production secrets, a pre-replay ledger backup, ordered full-history graph refresh, and a strict certification gate. Validated with 199 passing tests, typechecking, positive/negative certification checks, and a clean build; the production workflow itself has not been run.
- [ ] Operator runs the workflow on `main`, then hard-refreshes the live Research Lab and confirms June 2021 coverage. Existing nightly production hooks remain responsible for future sessions.
