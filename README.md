# ASTR

Clean-slate rebuild. The shared market-data foundation is implemented and verified;
researchers and live trading have not been rebuilt yet.

`daily_bars` now holds 3,254,980 authentic daily price rows across 2,417 tickers,
from 2020-07-27 through 2026-12-01. Columns: ticker,bar_date,open,high,low,close,volume.

- `bun run data:verify` — read and verify the saved baseline.
- `bun run data:catch-up` — fetch completed missing sessions from Alpaca.
- `bun test` — test calendar, pagination, gap and catch-up safeguards.

See `docs/ASTR_MASTER_BLUEPRINT.md` and `docs/MARKET_DATA_FOUNDATION.md` for the rules
and audit results. The ingestion code reads market data only and never places orders.
