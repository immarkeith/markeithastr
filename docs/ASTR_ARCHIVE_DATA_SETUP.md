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

The owner selected simulated held stocks across researchers, plus SPY, QQQ and DIA. Both intervals use three calendar months of retention, superseding the legacy Sports-only 7/30-day collector. Streams are unique on ticker/time, not researcher. A scheduled write detects empty interval storage and automatically runs the initial three-month backfill; later jobs catch up two days, automatically returning to full-window backfill if interval storage has missed a completed exchange session. Weekends alone are not gaps. Completed 5-minute and 1-hour bars are collected every ten minutes in the prepared GitHub workflow; interval resolution is independent of job cadence.

Ten-minute jobs reduce the broad DST-safe schedule to about 54 starts per weekday instead of 108, leaving practical runner headroom. Actual billable runtime and account-wide usage still need verification on the owner's GitHub account; $0 is a constraint, not a guarantee inferred from a schedule.

Only bars overlapping an actual exchange session are retained. Native hourly buckets can straddle the opening half-hour and contain extended-hours trading; these are authentic raw provider buckets, not invented regular-hours-only aggregates. No still-forming bucket is saved.

After daily sync, the prepared workflow recomputes operational paper holding snapshots from every registered researcher/version plus Sports. It does not append or overwrite saved research results. Snapshots carry exact run identity and completed-session `asOf`. The intraday workflow restores these snapshots from GitHub's cache and refuses stale, incomplete or malformed sources. A previous close's snapshot does not assert that today's opening trades have already been evaluated. Core-ETF-only manual dry runs are explicitly reported with zero holding sources.

Each incoming interval is committed and its OHLCV read back. Both verifications must succeed before pruning; an interval with no incoming data is never pruned. Deletes target only that interval's expired timestamps. Daily bars and researcher results are isolated. The legacy `sports:intraday` command now delegates to the universal collector; the old private retention RPC is not used by the production collector.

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
