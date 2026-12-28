# ASTR Sports Researcher — Sequential Build Roadmap

## Objective

Build the Sports Researcher as an independent, paper-only research system that learns
historical event-to-company relationships, develops formulas chronologically, records
mathematical P&L, and continues testing without placing orders or changing live trading.

The P&L graph is deliberately deferred. During this first researcher's development, save
all research categories—including individual stock evaluations, score components, and
intermediate calculations—so changing the later retention policy never requires repeating
the historical tests.

## Locked design rules

- Research only: no orders, money movement, live-trading changes, or production formula changes.
- Use authentic shared `daily_bars`; never invent missing prices or treat a verified non-listing as a failure.
- The company universe can expand when new relevant publicly traded companies are discovered.
- Relationships are time-scoped with `valid_from` and `valid_to`; sponsorships, broadcasts, ownership, and naming rights are not permanent.
- Formula inheritance is **Company Role → League → Specific Event**. A child inherits the parent baseline and overrides it only with evidence.
- Preserve Version 0 and every subsequent formula definition. Poor performance can move a formula to archived or retired, never erase its history.
- Initial development is chronological and point-in-time correct: a historical run cannot use events, relationships, revisions, or prices that were not yet available.
- Prospective results and retrospective replays are separate and can never be combined into one performance claim.
- Historical daily P&L is immutable. A new formula never rewrites results produced by an earlier formula.
- Every storage category is independently removable. In particular, deleting scores must not delete rankings, and deleting either must not alter P&L.
- No automatic retention deletion. If free storage approaches its limit, pause and report rather than silently discarding research.
- Runtime remains within GitHub, Vercel, the database, and approved free data providers. No paid source or Lovable runtime dependency.
- Major-event dates are primary inputs; individual game results are not required. A capped game response still cannot certify complete milestone coverage.
- Preserve original ticker history and evidence-dated continuity: PARA→PSKY is a merger successor, while MODG→CALY is a same-company rename. Never infer continuous price returns across either transition.
- Corporate ownership and commercial rights are different evidence types; Exhibit 21 does not establish sponsorships, broadcasting, licensing or every other agreement.
- An event-associated return is not proof of causation; compare own history, market, industry peers and matched non-event periods, with earnings/news confounders.
- Discovered holding horizons are company/context-specific expectations, not mandatory holding contracts. Initial risk exits use ATR; trailing momentum is a separate research variable, never a universal fixed 3% stop.

## Verified implementation status

- [x] Shared market-data foundation and daily automation (prior verification).
- [x] Phase 1 isolated storage: 14 categories, private access, explicit cleanup and rollback-only deletion matrix (prior verification).
- [x] Phase 2 starter TheSportsDB ingestion; truncation remains explicit.
- [x] Phase 2 reviewed history import and shared identity helpers: cited milestones, ownership/commercial typing, effective-dated ticker transitions and first-seen-safe retries.
- [x] Starter evidence: four NFL milestones, Disney/ESPN fiscal-2021 ownership observation, NFL/ESPN agreement announcement, PARA→PSKY (2025-08-07) and MODG→CALY (2026-01-16). These are observations, not complete operative relationship histories.
- [x] Commercial v3: five cited announcements and eight partner observations (NBA, MLB, Olympics, NCAA men’s basketball and UFC). Date-only announcements do not certify historical availability or operative intervals; parent/predecessor ticker mapping remains gated.
- [ ] Phase 2 exit gate: complete multi-league coverage, historical availability, operative relationship intervals and price-validated universe. Starter facts have unknown historical availability and cannot generate signals yet; details in `docs/SPORTS_HISTORY.md`.
- [x] Phase 3 Version 0 starter math and inheritance tests (prior verification).
- [ ] Phase 3 extensions: learned company/context horizons remain open; initial ATR(14) gap/touch exits and separate trailing-momentum observations are implemented and hand-tested.
- [ ] Phase 4: four-control event study and chronological replay engine are implemented, including six hand-reconciled tests. The real five-candidate audit saved 11 records and zero P&L because parent/ticker evidence remains gated; authentic qualifying P&L and its manual reconciliation remain open. See `docs/SPORTS_BACKTEST.md`.
- [ ] Phases 5–7: formula evolution, continuous research, full-run audit and retention review.
- [ ] Phase 8 P&L-only graph: deferred until verified results and requested design.

## Storage map: separate facts, calculations, and results

Each category receives its own table or family of tables with explicit unique keys. There
are no cross-category cascade deletes. References retain their historical identifiers even
when another category is independently removed.

| Category | What is preserved | Independent deletion behavior |
| --- | --- | --- |
| Formula definitions | Version 0+, parameters, parent context, creation/effective dates, lifecycle state | Does not delete scores, rankings, evaluations, or P&L |
| Formula scores | Precise performance values, metric-method version, evaluation period | Rankings and P&L remain unchanged |
| Formula rankings | Materialized rank snapshots, comparison group, `as_of` date | Scores and P&L remain unchanged |
| Daily P&L | Date-by-date mathematical results under the formula actually active | Never recalculated or cascade-deleted |
| Mathematical holdings | Entry/exit dates, researcher-selected horizon, formula/context used | No broker orders; independent of summaries |
| Stock evaluations | One row per evaluated company/opportunity with its result | Does not alter formulas, scores, rankings, or P&L |
| Score components | Event, exposure, reaction, volume, risk, and other intermediate values | Can be removed without removing evaluation outcomes |
| Test runs | Run timestamps, mode, coverage, status, errors, retry/audit details | Does not erase research results |
| Entities | Leagues, teams, players, events, companies, tickers | Historical references in other categories remain intact |
| Relationships | Company role, validity dates, provenance, confidence, revisions | Does not delete events or market data |
| Event evidence | Event timestamps, announcement/discovery timestamps, source evidence | Does not delete calculated research output |
| Source runs/raw evidence | Original responses, source health, ingestion timestamps, failures | Can be managed separately from normalized facts |
| Universe history | When and why a ticker entered or left the eligible research universe | Does not alter prior evaluations |

Before implementation, a deletion matrix test will prove each allowed deletion in isolation.
Shared permanent `daily_bars` is never part of Sports Researcher cleanup.

## Phase 1 — Isolated research foundation

### Build

1. Add the separate Sports Researcher tables and audit categories above.
2. Add idempotency keys for source records, events, relationships, evaluations, formula runs, holdings, and P&L.
3. Add private service-only access and keep all research writes outside live-trading paths.
4. Add storage and row-count reporting by category, with no automatic pruning.
5. Add administrative cleanup commands that target exactly one category and require explicit selection.

### Verify

- Repeating an insert/create operation cannot duplicate a record.
- Deleting scores leaves rankings readable; deleting evaluations leaves P&L unchanged.
- No Sports Researcher table has a cascade path into `daily_bars` or live-trading records.
- Anonymous/browser access cannot read private research or source evidence.

**Exit gate:** the complete storage and deletion matrix passes before event ingestion begins.

## Phase 2 — Sources, entities, events, and the time-aware relationship graph

### Build

1. Create a free-source registry with health, rate-limit, fallback, and last-success tracking.
2. Connect the approved free sources as needed: TheSportsDB and official schedules for sports events; SEC EDGAR, official company/league announcements, press releases, and Wikidata for company relationships.
3. Normalize leagues, teams, players, companies, tickers, venues, and events without locking the initial ticker universe.
4. Record separate `occurred_at`, `announced_at`, `source_published_at`, and `first_seen_at` timestamps. Point-in-time tests use information availability, not merely the event date.
5. Map companies through roles such as Broadcaster, Apparel/Equipment, Sportsbook/Betting, Venue/Naming Rights, and Beverage/Sponsor.
6. Save relationship provenance and revisions with validity intervals. Conflicting sources remain visible rather than being silently merged.
7. Discover candidate new public companies, then validate ticker identity and historical listing coverage before adding them to the research universe.

### Verify

- A broadcaster or sponsor change is represented as a new validity interval, not a rewrite of history.
- A backtest dated before an announcement cannot see that announcement.
- SEC is used when authoritative but is not treated as the only possible evidence.
- Source failure produces an explicit unresolved state, never fabricated events or relationships.
- New-universe additions have an auditable reason and effective date.

**Exit gate:** a seeded multi-league sample replays with correct point-in-time relationships and source evidence.

## Phase 3 — Version 0 starter formula and hierarchical contexts

### Build

1. Preserve a simple, explainable Version 0 baseline before optimization.
2. Calculate separate components for event significance, company exposure, historical reaction, abnormal volume, downside/risk, and market-adjusted response.
3. Implement context resolution in this order: Company Role baseline → League modifier → Event modifier.
4. Store the fully resolved parameters used for each evaluation so later inheritance changes cannot rewrite old calculations.
5. Define holding-horizon recommendations independently for the Sports Researcher; no universal same-day liquidation.
6. Record a no-signal outcome when evidence is insufficient rather than forcing a selection.

### Verify

- A league or event with no override inherits its parent values exactly.
- A supported override changes only its intended context.
- Broadcaster and Apparel contexts can respond differently to the same event.
- Every score can be traced to its formula version, context, inputs, and calculation time.
- Missing prices remain missing and are excluded or unresolved according to an explicit rule.

**Exit gate:** hand-calculated examples match the engine, including inheritance and no-signal cases.

## Phase 4 — Chronological initial historical development

There is **no fixed historical start date**. June 1, 2021 was only a hypothetical example.
The initial run begins at the earliest session for which authentic market data and reliable
point-in-time event/relationship evidence can be reconstructed. Earlier history is included
whenever the evidence supports it; the selected start and its evidence coverage are recorded
rather than hardcoded. Missing early evidence is never replaced with assumptions.

### Build

1. Create bounded, resumable runs that advance one actual exchange session at a time in Eastern Time.
2. On each session, expose only information available at the simulated decision time.
3. Resolve the eligible universe and relationships as of that session.
4. Run the active formula for each relevant company and preserve every evaluation and score component.
5. Convert qualifying hypotheses into mathematical holdings using the selected entry, horizon, and exit rules—without broker orders.
6. Mark open holdings using actual subsequent daily bars and append the day's P&L under the formula version that governed it.
7. Evaluate evidence only after outcomes are eligible; protected validation periods remain untouched by discovery.
8. Save run checkpoints so retries continue idempotently without repeating or duplicating completed work.
9. Compare each event window with the company's own normal history, market performance, contemporaneous industry peers and matched non-event calendar periods. Preserve all controls and earnings/news confounders; classify association and unresolved evidence rather than assert causation.

### Point-in-time P&L rules to lock before the run

- Signal cutoff and earliest permitted entry session/price.
- Standard mathematical allocation and treatment of overlapping holdings.
- Holding-period exit, early-exit, delisting, halt, and missing-bar behavior.
- Company/context-specific discovered horizons versus ATR-based safety exits; trailing momentum is recorded independently. A horizon is an expected edge duration, not an obligation to hold or an unvalidated universal liquidation rule.
- Mark-to-market convention and any modeled friction.
- Treatment of events announced during, before, or after market hours.

These rules are versioned with the evaluation methodology so scores remain comparable.

### Verify

- Future-event and future-price tests prove there is no look-ahead leakage.
- A replay cannot rewrite previously recorded P&L.
- Re-running any date range produces no duplicate evaluations, holdings, scores, rankings, or P&L.
- Protected validation data cannot promote or tune a discovery candidate.
- Counts reconcile: processed sessions, eligible companies, evaluations, holdings, closed outcomes, unresolved cases, and P&L days.

**Exit gate:** a small historical interval is manually reconciled before the full multi-year run.

## Phase 5 — Formula learning, versioning, scores, and rankings

### Build

1. Let the researcher propose candidates from accumulated evidence without copying another researcher's formula.
2. Compare candidates with the current contextual champion across return, drawdown, consistency, downside, and friction—not profit alone.
3. Save every candidate, including one-day and unsuccessful versions, as active, archived, or retired.
4. Store exact performance scores with sufficient precision, methodology version, evaluation period, and comparison universe.
5. Store rankings as dated snapshots, separately from scores.
6. Allow contextual reuse: for example, an older broadcaster formula can remain preferred for NBA Finals while a newer broadcaster formula handles ordinary sessions.
7. Treat roughly 30 eligible testing sessions as a review point, not automatic failure; account for sparse seasons and immature long-horizon outcomes.
8. Label retrospective challenger replays separately from genuine prospective performance.

### Verify

- Version 0 and failed candidates remain retrievable.
- A candidate cannot replace a champion without passing the protected comparison rules.
- An event-specific result does not overwrite the broader company-role baseline.
- Ranking snapshots remain readable after their separate score rows are removed.
- Retrospective results never inflate prospective rankings or P&L.

**Exit gate:** the full version genealogy and contextual selection decisions are reproducible from saved evidence.

## Phase 6 — Continuous research after initial development

### Build

1. Add a manual continuation command and an automated after-close schedule aligned to completed exchange sessions.
2. Continue from the last completed research session, catching up missed days safely.
3. Ingest newly available events and relationship evidence without backdating their first-seen timestamps.
4. Run the active contextual formulas, update mathematical holdings, and append immutable daily P&L.
5. Preserve all ongoing evaluations and intermediate calculations under the same no-pruning policy.
6. Expand the universe when validated new relationships appear.
7. Record source failures, unresolved outcomes, formula reviews, and storage usage; no silent fallback or deletion.

### Verify

- A second run on the same session is a no-op.
- A missed run catches up in chronological order.
- A non-trading day does not create market outcomes.
- New information affects only sessions at or after its availability timestamp.
- Continuous research cannot call order endpoints or modify other researchers/live trading.

**Exit gate:** historical development transitions into daily continuation with no gap, duplicate, or P&L rewrite.

## Phase 7 — Full-run audit and retention review

### Build and verify

1. Run the complete initial chronological development only after the small-range reconciliation passes.
2. Produce category-level counts and storage usage, formula genealogy, score/rank snapshots, unresolved records, and daily P&L totals.
3. Reconcile samples independently against source events and raw daily bars.
4. Exercise each selective-deletion operation on a disposable test dataset before any real cleanup.
5. Present the saved categories so you can decide what later researchers must retain; do not apply those decisions retroactively without approval.

**Exit gate:** the Sports Researcher is behaviorally verified and its retained dataset is understood before UI work begins.

## Phase 8 — P&L graph, only when requested

- Build strictly from the immutable daily P&L category.
- The graph is a P&L performance curve only: no event flags, catalyst markers, or price-chart overlays.
- Exact visual design waits for your instructions.
- Changing formula versions or deleting evaluations/scores/rankings must not change historical P&L already displayed.

## Explicitly outside this roadmap stage

- Other researchers and their retention policies.
- Live selection, orders, allocation, or production rule integration.
- The separate AI Engineer project.
- Automatic deletion of Sports Researcher development data.

## Implementation order

**Storage isolation → historical graph/events → Version 0 and inheritance → small chronological replay → formula evolution → full historical development → continuous daily research → retention review → P&L graph later.**

Each phase must pass its exit gate before the next begins.

## Blind discovery and paired historical tests (new requirement; implementation pending)

Extend the existing researcher, without replacing formulas or seeding the discovery test with known examples. Independently scan historical sports reporting, athlete agreements, sponsorships, apparel/equipment use, events and corporate disclosures. Resolve direct and indirect company relationships, historical ticker identity, evidence timestamps and validity intervals. Record discoveries even when no market edge exists.

1. **Historical real-time simulation:** freeze the source universe and discovery procedure before each run; reveal only evidence verifiably public at each simulated cutoff. Record discoveries, unresolved links, decisions, executable paper entries/exits and actual subsequent outcomes. Unknown publication times cannot qualify.
2. **Hindsight opportunity analysis:** only after freezing the first run, inspect later evidence and missed relationships/events. Distinguish information actually available at the original decision time from information only revealed later. Estimate counterfactual paper outcomes using authentic prices, realistic entry timing, costs and the same market controls; label hindsight-only opportunities separately from actionable misses.
3. Compare both runs by event, relationship and ticker; classify missing source coverage, failed entity resolution, missed signal, incorrect interpretation and genuinely unknowable information. Preserve original results and keep hindsight P&L outside predictive accuracy and prospective rankings.
4. Use findings to propose new formula versions; freeze candidates and evaluate on a separate unseen chronological period. No private test examples, fabricated facts or forced trades.

Acceptance: independent discovery from approved sources, reproducible paired runs, no future-evidence leakage, immutable original results, explicit source coverage and separate counterfactual reporting. Do not mark implemented until executable code and tests pass.
