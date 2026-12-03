# Sports Researcher — Phase 1 storage

## Scope

Storage only. No events have been ingested, no formulas run, no historical replay
started and no chart built. Existing daily-price ingestion and live records are untouched.

The 14 research categories in `src/sports-research/storage.ts` match the sequential
roadmap. A fifteenth table holds immutable cleanup audits. Every category has its
own unique `record_key`, UUID, schema version, creation timestamp and JSON snapshot.
There are no foreign keys or cross-category cascade paths.

## Snapshot contract

- Keys are deterministic within each category: include source identity/revision,
  formula/context/version, stream/mode, session and ticker as appropriate. Do not
  generate a new random key for an ingestion retry.
- Store a complete snapshot rather than requiring a join to removable data. Rankings
  include ranked formula identifiers, comparison universe, as-of date, mode, methodology
  and the values needed to interpret the ranking after score deletion.
- Formula definitions include the full parameters, ancestry, provenance and effective
  time. Later revisions get a new key; Version 0 is not overwritten.
- P&L keys distinguish retrospective/prospective streams and sessions. Payloads retain
  actual governing formula/context, allocation/marking methodology and recorded results.
  Never combine the two modes or regenerate old records under new formulas.
- Store exact decimal scores, prices and P&L as decimal **strings**. JSON preserves
  strings losslessly; JavaScript numeric conversion cannot preserve arbitrary precision.
- Relationship/event snapshots retain occurred, published, announced, first-seen and
  validity timestamps, historical identifiers, source provenance and revisions.
- Raw evidence is an object containing the original text/response and acquisition metadata;
  it is separate from source runs and normalized events/relationships.
- Category-specific payload validators and query indexes come with the later engines;
  Phase 1 deliberately does not invent entry/exit or formula rules.

`SportsResearchStore.append` accepts complete snapshots, checks the storage ceiling,
inserts new evidence and compares an existing key on retry. A different payload or
schema version under that key fails rather than silently discarding or rewriting evidence.
P&L has both restricted service privileges and database update/delete guards.

## Commands

Use existing `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` environment credentials
in the intended GitHub/Vercel runner; never paste credentials into source or command output.

```sh
bun run sports:report
bun run sports:report --budget-bytes 500000000
bun run sports:verify
```

The report lists counts/bytes for each category plus actual whole-database size. The
report's default 500,000,000-byte ceiling is configurable and **not** a promise of
remaining provider quota: indexes, other tables, database overhead and provider billing
measurements also matter. No retention schedule or automatic deletion exists. A future
runner must supply its ceiling when calling `append` and stop on a capacity error.

The real database verifier checks all 14 categories for duplicate prevention, deletes
one fixture category at a time and verifies all 13 others are still readable. It verifies
that P&L update/delete and shared-bar cleanup attempts fail. All fixture writes and
cleanup audits roll back before the function returns. It takes no caller input and is
service-only; narrowly scoped owner privileges exercise the immutable guard itself.

`storage.integration.test.ts` also exercises the actual library append/retry/readback,
preview/confirmation and score-versus-ranking cleanup path when service credentials
are present. It removes its disposable score/ranking records in `finally`; immutable
cleanup audits intentionally remain as evidence that these explicit operations ran.

Manual cleanup defaults to a preview:

```sh
bun run sports:cleanup --category scores --key example-score-key --reason "Explicitly selected obsolete score"
```

Only adding `--confirm scores` executes that exact selection. Repeat `--key` for
additional keys (up to 1000). It never selects a whole category automatically. Daily
P&L, permanent shared daily bars, other researchers, and live tables are not permitted.
Cleanup and its audit insert are one atomic database operation. The command is an
administrative capability, not authorization to remove real research without a request.

## Portability

The migration tool applies the schema to this connected database. If the external
GitHub/Vercel runner points to a different independently managed database, the new
new migration files must be applied there too before the commands work. A local
success does not establish that another deployment uses this schema. No new credentials
or paid integrations are required for Phase 1.

## Verified Phase 1 result — December 3, 2026

- All 26 tests passed, including real database append/retry/readback and manual cleanup.
- The rollback verifier passed 14 idempotency checks and 13 deletion-isolation cases.
- Catalog checks confirmed all 15 tables have RLS enabled, no foreign keys, and no
  anonymous or authenticated table access. Functions grant execution only to service
  credentials. The linter's no-policy notices are intentional for these service-only tables.
- Anonymous HTTP checks could not validate the available browser credential (API root
  returned 401), so HTTP-level anonymous denial is not claimed; access isolation was
  established through actual grants/RLS and successful service-only operations.
- All disposable research records were removed; explicit cleanup audit records remain.
- Initial whole-database report: 468,888,723 bytes, about 31 MB below the configured
  500,000,000-byte ceiling. This is a storage warning for future ingestion, not free-tier
  quota certification. Measure again before Phase 2; do not silently prune or upgrade.
- Preview diagnostics report `build OK`. Regenerated required JSON field types also
  required a non-null JSON annotation in the existing market-data audit writer; its
  behavior is unchanged and all market-data tests still pass.