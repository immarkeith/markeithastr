# ASTR architecture rules

- The rebuild is sequential: finish and verify the shared market-data foundation before researcher or live-trading modules.
- `src/market-data/` is a TypeScript ingestion library with CLI entry points in `scripts/`; it runs with environment credentials on GitHub/Vercel and stores shared bars in Supabase without any Lovable runtime dependency.
- Alpaca's exchange calendar controls completed sessions, including Eastern DST, holidays and early closes; never infer sessions from weekdays alone.
- Daily bars are raw, unadjusted IEX data fetched in bounded symbol batches with pagination. Upserts use `(ticker, bar_date)` for idempotent retries.
- Never synthesize absent prices. Distinguish resolved downloads, provider-confirmed empty responses and unresolved failures in the private audit tables.
- Market-data code may read with the live Alpaca key but must never call order endpoints; only a separately authorized future live engine may place orders.
- Keep the portable static frontend in `public/`; the requested Sports P&L screen reads a compact offline export of immutable saved results, so it needs no runtime platform or database credentials. Data-foundation checks remain CLI/test-only.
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
- Shared research identity helpers live in `src/research/` without provider or storage dependencies so every researcher can reuse ownership/commercial typing and cited ticker transitions.
- Reviewed Sports history bundles are validated before writes, preflight changed-input collisions, and preserve stored first-seen timestamps on retries; imports are resumable and never produce holdings or P&L.
- Date-only milestones retain a local calendar date and null occurrence time; source publication metadata is not automatically historical availability, preventing fabricated midnight timestamps or look-ahead leakage.
- Commercial announcement observations use one-day observation intervals and separate announced season terms; operative rights and parent/ticker resolution require independently cited effective dates and amendment review, preventing announced terms from becoming perpetual exposure.
- Sports replay is deterministic and paper-only: post-event next-session open entries, matured resolved four-control history, equal available-cash allocation across all qualifiers, realistic ATR gap/touch exits, immutable decimal-string P&L, and explicit evidence/missing-data gates.
- `src/sports-research/continuous/` is the independent no-cash-limit walk-forward engine; its CLI writes separate research snapshots, while the targeted intraday CLI handles only backtest-selected holdings so broad archives cannot exhaust free storage.

- `scripts/sports-graph-export.ts` reads only the canonical saved run, formula and P&L, validates terminal reconciliation, and exports chart-safe fields; it never regenerates results or widens service-only database access.

- Holding benchmark references are immutable private snapshots with portable offline copies; archive reported counts with provenance rather than relabeling them as success probabilities.
- Frontend period returns divide endpoint equity by the saved session immediately preceding the selected range (100 at inception); never subtract cumulative returns.
- Trade exports preserve decimal strings and original run/formula identity; new researcher rules require new immutable runs, never rewrite Sports baseline.
