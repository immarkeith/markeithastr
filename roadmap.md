# ASTR rebuild roadmap

## Current: shared market-data foundation

- [x] Update the master blueprint with researcher-owned holding periods and confidence/allocation-based live selection.
- [x] Step 1: Verify the `daily_bars` baseline, uniqueness key and lookup indexes.
- [x] Step 2: Add exchange-session handling and a batched Alpaca daily-bar client.
- [x] Step 3: Add per-ticker gap detection, durable gap status and bounded multi-session backfill.
- [x] Step 4: Run the initial catch-up through 2026-12-01 and verify 3,254,980 rows, 2,417 tickers and zero unresolved gaps.
- [x] Save the SEC EDGAR identification and TheSportsDB public key; generate the missing cron secret.
- [x] Step 5: Secured Vercel Cron (21:30 UTC weekdays) plus GitHub Actions backup and manual run.
- [ ] Confirm the first automated run after the user adds Vercel/GitHub variables.

## Later rebuild stages

- [ ] Researcher math, scoring and mathematical result logging.
- [ ] Live trading with confidence eligibility, researcher-owned exits and short/long allocation safeguards.
- [ ] Dashboard.
- [ ] Sports/Entertainment/Events and BYOB as separately verified modules.
