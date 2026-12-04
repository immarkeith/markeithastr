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
- Sports Phase 1 is a standalone storage library and CLI with service-only database access; no app UI, broker imports, or runtime platform dependency, to keep research isolated.
- Sports categories use versioned, self-contained JSON snapshots with unique per-category record keys and no foreign keys; historical identifiers survive independent cleanup. Preserve exact decimal amounts as strings.
- Sports storage appends evidence and rejects changed-input key collisions; mutable domain lifecycles must be introduced explicitly in later phases rather than overwriting history.
- Manual Sports cleanup requires one allowlisted category, explicit bounded keys, a reason and matching confirmation; P&L and cleanup audits are immutable, and the deletion matrix runs only in a rolled-back fixture transaction.
- Sports writers check an operator-supplied byte budget and pause rather than prune; category reports measure actual database/relation bytes without automatic cleanup.
- Sports events keep their first first-seen timestamp; re-ingesting the same event never rewrites it, and free-tier truncation is recorded as `possibly_truncated` rather than treated as complete coverage.
- Company relationships are stored only with a cited source and validity dates; never seed sponsorships or media deals from memory.
- Version 0 overrides at league/event level require an evidence note; without enough prior reactions or current volume the outcome is no-signal.
