# ASTR market-data foundation

This module protects and extends the shared `daily_bars` history. It does not run
researcher formulas or place orders.

## Verified baseline

At the clean-slate rebuild, `daily_bars` contains **3,247,828 rows**, **2,417 tickers**,
from **2020-07-27 through 2026-11-25**. Its primary key is `(ticker, bar_date)` and it
also has a `bar_date` lookup index. No historical rows are replaced by synthetic data.

## Verified initial catch-up

The first live-data catch-up completed through **2026-12-01**. It downloaded the
2026-11-27 early close, 2026-11-30 and 2026-12-01 sessions:

- **7,152 new bars** stored; final total **3,254,980 rows** across **2,417 tickers**.
- Per-session totals: 2,403 bars on November 27, 2,403 on November 30 and 2,346 on December 1.
- **99 ticker/session absences** were explicitly confirmed by Alpaca and recorded as
  `verified_no_bar`; no prices were fabricated for them.
- **0 unresolved gaps and 0 failed batches**. The audit run is
  `40c99d2c-1497-4c47-801a-bab3def89555`.

## Catch-up behavior

1. Read the saved baseline and begin after its latest session (or use an explicit range).
2. Ask Alpaca's exchange calendar for actual sessions. Holidays, early closes and Eastern
   daylight-saving changes come from the calendar rather than weekday guesses.
3. Wait 15 minutes after the exchange close before treating a session as available.
4. Find absent ticker/session pairs. Historical checks stay inside each ticker's observed
   listing span; forward catch-up checks every known ticker.
5. Download **raw, unadjusted IEX daily bars** from Alpaca Market Data v2 in batches of at
   most 100 symbols, following every page token.
6. Upsert by `(ticker, bar_date)` so retries are idempotent. A failed batch leaves explicit
   unresolved gap records and a nonzero command exit; it is never recorded as a success.
7. A completed response with no bar is stored as `verified_no_bar`. This can represent a
   halt, delisting or other genuine absence; it is not replaced with an invented price.
8. Re-read the final row count and require it to equal the old count plus genuinely new
   unique bars. Private run and gap tables preserve the audit trail.

## Commands

```bash
bun run data:verify
bun run data:catch-up
bun run data:catch-up -- --start 2026-11-26 --end 2026-11-30
bun test
```

Required runtime values: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`,
`ALPACA_LIVE_KEY_ID`, `ALPACA_LIVE_SECRET_KEY`, and optionally
`ALPACA_LIVE_ENDPOINT` (defaults to `https://api.alpaca.markets`). The commands use the
live key only for market-data reads; they never call Alpaca's order endpoints.

The first catch-up is step 4 of the foundation. Automated scheduling is deliberately left
for step 5, after the initial result and audit counts have been verified.

## Step 5: automated schedule

- **Vercel Cron** calls `/api/market-data/daily` at 21:30 UTC on weekdays (16:30 EST / 17:30 EDT).
  It requires `Authorization: Bearer $CRON_SECRET`; anything else gets 401.
- **GitHub Actions** (`Daily bars backup sync`) runs at 22:30 UTC on weekdays and has a manual
  "Run workflow" button with optional start/end dates.
- Both catch up every missed session since the last stored date, so holidays, missed days and
  double runs are harmless.
