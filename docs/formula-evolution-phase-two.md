# Formula evolution — Phase 2, batch 1

## Delivered

The first implementation batch adds **pure, disconnected research preparation**, not a historical research run:

- `src/lib/formula-splitter.ts`: anchored chronological windows resolved against supplied authentic exchange sessions, separate holdout, indicator-only warm-up, training entry purges, outcome cutoff checks, and prior-session-only feature slicing.
- `src/lib/formula-generators.ts`: deterministic, bounded proposals for each of the seven lanes from its supplied verified V0, lane-owned weight transfers, authentic optional gate experiments, holding-duration controls, semantic deduplication and resumable batches.
- `src/lib/formula-evolution-phase2.test.ts`: temporal-leakage, 180-session maturity, independence, benchmark preservation and bounded-proposal tests. Fixtures are synthetic and make **no historical performance claims**.

No database writes, migrations, provider requests, paid services, scheduled jobs, broker calls or changes to existing researchers, graphs, picks or books occur. These modules have no operational imports or callers. No champion is promoted.

## Explicit corrections to conflicts in the preceding detailed plan

1. **20-session purge conflicts with the already approved 60/180-session horizons.** The purge uses the longest configured horizon. All seven Phase 1 horizons (1, 3, 5, 10, 20, 60, 180) remain supported. The illustrative 2-session horizon is not silently added to the registry contract.
2. **“Reject below 30 trades” conflicts with insufficient-evidence safeguards.** This batch does not classify performance. The existing 30-evaluated-session review remains a review point, never automatic failure.
3. **Allow 20–25% worse drawdown / pass 60% of folds conflicts with Phase 1 promotion contracts.** No weaker promotion rule is introduced. Frozen Phase 1 multi-metric requirements remain authoritative; numerical improvements are not selected after observing test results.
4. **Lead copying specialist formulas conflicts with researcher independence.** Lead proposals start from its own configured core V0. Consensus/performance-weighted alternatives are not implemented or made the default.
5. **Illustrative SQL/status names conflict with the installed Phase 1 schema.** No `researcher_seasonal_evidence` table or unrecognized lifecycle status is invented. A later persistence adapter must use the actual registry/archive/seasonality contracts.
6. **Using trade returns as daily equity returns misstates Sharpe and compounds overlapping positions.** No performance scorecard or invented equity curve is emitted in this batch. The simulator must produce a cash-aware daily portfolio before evaluation.

## Boundary semantics

The approved candidate execution convention is decision before session T, features through T-1 close, entry T open, fixed maximum exit T+H close. An H=1 result therefore uses the next session close, not entry-session close. This batch only splits eligible decision dates; execution remains next-batch work.

Training entries whose maximum holding could reach the next evaluation period are purged. Training **labels** must also end at or before the last pre-validation session. Each evaluation segment reserves its final maximum-horizon entries as immature so labels cannot spill into the next protected segment. Shorter-horizon recovery of those reserved entries can be added per horizon later without sharing longer-horizon future labels.

Earlier evaluation periods may enter a later fold's training window, as in normal anchored walk-forward research, once their outcomes have matured. The final holdout is not part of any earlier fold's training. Empty immature evaluations are preserved as insufficient data, not zero performance. The session list must come from an authoritative completed-session foundation; the splitter checks ordering and dates but **cannot certify market-data authenticity or point-in-time universe membership**.

For duration-specific comparisons, call the splitter with that single horizon for both candidate and benchmark. A joint grid uses the longest horizon conservatively; the illustrated six-month folds may contain no mature 180-session evaluations. They must not silently shorten the hold or claim adequate long-horizon evidence. Longer protected evaluation windows require a predeclared plan before results are inspected.

Candidate generation accepts no data or performance metrics, so it proposes alternatives without observing protected results. This is not yet a sealed research execution boundary: the next evaluator must freeze the training-selected candidate definitions, holding policy, friction, promotion policy and dataset fingerprint before reading validation/holdout. Proposals are explicitly `UNTESTED` and remain in memory; never backdate them as formulas actually used since 2021.

## Batch/resume contract

Generate up to ten proposals per call. Inputs include lane, verified lane V0, horizons, revision, offset and retained/excluded signatures. Use returned `next_offset` only with the **same** baseline/horizons/exclusion manifest. If exclusions change, restart offset zero; semantic signatures prevent previously retained proposals from repeating. The caller must verify that the baseline belongs to that lane when reading the registry; ownership checks alone cannot prove provenance.

No optional seed gate is relabeled as an original default. Weight transfers explore five percentage points at a time as a bounded first search family, not a claim of optimality. Lookbacks/bands are retained but this batch does not claim to execute new indicator definitions. New indicator/exit families require validated versioned execution support before registration.

## Next implementation batch (not delivered or activated)

1. Read-only, paged authentic historical inputs with documented corporate-action and listing/universe provenance; no percentage coverage gate or invented bars.
2. Point-in-time indicators and cash-aware fixed/dynamic holding simulation; explicit missing-mark/pending rules, comparable predeclared friction and no settlement of unverifiable marks.
3. Training-only selection and a frozen evaluation manifest before protected validation/holdout; separate V0 and champion benchmarks with identical sessions and friction.
4. Daily portfolio risk/return metrics and frozen policy classification; inadequate or immature evidence stays insufficient rather than permanent failure.
5. Persist every attempted definition/result to the actual Phase 1 archive and seasonal hypotheses, with resumable bounded receipts; no champion mutation or automatic activation.
6. Run and verify a bounded genuine-history experiment before any broad history research or continuous scheduling. No historical experiment has been run by batch 1.

Production Phase 1 deployment/migration was reported successful by the operator; a successful seven-lane production read-only result was not supplied here, so that verification remains separate.