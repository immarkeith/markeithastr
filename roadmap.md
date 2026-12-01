# ASTR rebuild roadmap

## Current: shared market-data foundation

- [ ] Update the master blueprint with researcher-owned holding periods and confidence/allocation-based live selection.
- [ ] Step 1: Verify the `daily_bars` baseline, uniqueness key and lookup indexes.
- [ ] Step 2: Add exchange-session handling and a batched Alpaca daily-bar client.
- [ ] Step 3: Add per-ticker gap detection, durable gap status and bounded multi-session backfill.
- [ ] Step 4: Run the initial catch-up through the latest completed session and verify row/ticker/date counts.
- [ ] Save the SEC EDGAR identification and generate the missing cron secret.
- [ ] Step 5 (next): Add the secured automated post-close schedule and manual run controls.

## Later rebuild stages

- [ ] Researcher math, scoring and mathematical result logging.
- [ ] Live trading with confidence eligibility, researcher-owned exits and short/long allocation safeguards.
- [ ] Dashboard.
- [ ] Sports/Entertainment/Events and BYOB as separately verified modules.
