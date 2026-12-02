# ASTR architecture rules

- The rebuild is sequential: finish and verify the shared market-data foundation before researcher or live-trading modules.
- `src/market-data/` is a TypeScript ingestion library with CLI entry points in `scripts/`; it runs with environment credentials on GitHub/Vercel and stores shared bars in Supabase without any Lovable runtime dependency.
- Alpaca's exchange calendar controls completed sessions, including Eastern DST, holidays and early closes; never infer sessions from weekdays alone.
- Daily bars are raw, unadjusted IEX data fetched in bounded symbol batches with pagination. Upserts use `(ticker, bar_date)` for idempotent retries.
- Never synthesize absent prices. Distinguish resolved downloads, provider-confirmed empty responses and unresolved failures in the private audit tables.
- Market-data code may read with the live Alpaca key but must never call order endpoints; only a separately authorized future live engine may place orders.
- Keep the preview's static placeholder until the dashboard stage; data-foundation checks use the CLI and tests rather than adding dashboard UI prematurely.
- Daily sync runs twice by design: Vercel Cron `/api/market-data/daily` (Bearer `CRON_SECRET`) and a later GitHub Actions backup; both are safe because daily mode is idempotent and catches up from the last stored session.
- Cron times are UTC and set after the latest possible close (DST-safe); the calendar's 15-minute settlement check decides what is actually complete.
