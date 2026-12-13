# ASTR deployment, ownership and storage

Verified December 13, 2026. The personal Vercel site is reachable; external account ownership and backend independence remain separate checks.

## What can be confirmed here

- The project URL lookup reports a published Lovable-hosted site and its Lovable preview. It returns no Vercel or custom-domain address.
- The owner supplied **https://markeithastr.vercel.app**. An HTTP check returned 200 with Vercel hosting headers and the ASTR page. A headless browser loaded all seven researcher charts and C&E's saved history without page errors; every observed request stayed on `markeithastr.vercel.app`.
- No standard connected service is available in this session. No Vercel dashboard or external account was inspected; no independent site ownership, external database destination or external scheduler state is verified.
- The repository contains `vercel.json`, a static deployment build that copies `public/` into `dist/`, a secured Vercel daily market-data function at `api/market-data/daily.ts`, and GitHub Actions workflow definitions.
- The live page confirms a Vercel deployment exists. Configuration files and public-page checks do not establish which GitHub revision is deployed, whether privileged secrets are configured, or whether scheduled jobs currently succeed.
- The current project database is Lovable Cloud. A Vercel frontend connected to that same database would still depend on Lovable Cloud; moving the frontend alone does not complete independence.

**Personal ASTR website: [https://markeithastr.vercel.app](https://markeithastr.vercel.app).** The saved-results frontend worked in the browser with no observed Lovable or AI requests. This does not establish the data-writing jobs' database destination or external account ownership. The earlier Lovable links were not the requested personal deployment.

## Owner's target

ASTR's hosting, code/scheduled execution and persistent database should be under the owner's accounts on **Vercel, GitHub and Supabase**, respectively. Researchers and saved-results graphs must not require Lovable, ChatGPT or another AI bot to run. External market-data providers such as Alpaca remain explicit data sources; these are not AI-agent execution dependencies.

The reviewed researcher modules implement deterministic calculations; the graph reads saved JSON exports; no model invocation was found in these paths. This supports AI independence of those reviewed parts, not blanket certification of all future ASTR features or current production autonomy. Continuous researcher scheduling remains unfinished on the roadmap. Development assistance here is not a runtime requirement.

## Hosting is not the storage problem

The website's hostname does not create or duplicate millions of stock bars. Serving the same site from Vercel will not, by itself, shrink its database. Storage grows when data is retained and indexed; a destination database with the same archive still needs comparable storage.

Read-only database inventory on December 13, 2026:

| Item | Bytes | Notes |
|---|---:|---|
| Whole current database | 496,356,499 | About 496.36 decimal MB; not an external Supabase measurement |
| `daily_bars`, including indexes/TOAST | 400,965,632 | About 80.8% of total database bytes |
| `scan_scores`, including indexes/TOAST | 37,871,616 | Another material retained category; deletion not approved |
| `market_data_gaps`, including indexes/TOAST | 12,673,024 | Gap audit; inspect dependencies before cleanup |

Other relations and database overhead account for the remainder; total database size is not simply the sum of user table payloads. The prior 500,000,000-byte operational budget is a project guardrail, not a freshly verified external account quota. Database byte totals can change due to maintenance and concurrent activity without changing the daily-bar count.

Current shared archive: **3,330,083 bars, 2,462 tickers, 1,601 distinct stored dates, July 27, 2020–December 8, 2026**. This turn confirmed those counts. Distinct stored dates are not independently revalidated exchange sessions in this inventory query.

The six non-Sports researchers have 24 saved V1 records. Sports uses its separate canonical storage. Compact formulas, curves and trade exports are much smaller than the market archive. No table was cleared or moved in this request.

## Off-database copy of the price history

On December 13, 2026 the whole `daily_bars` archive was packaged into two downloadable files for the owner to keep in storage of their own choosing. They hold the same data; only one needs keeping.

| File | Contents |
|---|---|
| `astr_daily_bars_2020_2026.zip` (54,681,148 bytes) | One CSV with a header row (`ticker,bar_date,open,high,low,close,volume`), a README and a manifest with checksums |
| `astr_daily_bars_2020_2026.parquet` (49,124,738 bytes, SHA-256 `274080ba5a546eb51f2f3ac85e9f83218020e9f5c00d8d7138ffeabddff19815`) | The same rows in Parquet |

Both hold 3,330,083 raw unadjusted daily bars for 2,462 tickers on 1,601 stored dates, July 27, 2020–December 8, 2026. The source CSV snapshot's SHA-256 is `b21d744425b28a4dc50722114c5efeed9473b5b5a686df214678a5fcb1bce9c0`, the same fingerprint the researcher runs record. Every Parquet value was compared with that CSV, and the counts and date range match the live table; a fresh row-by-row comparison against the database was not made. No credentials, intraday bars or P&L are inside.

The files are not in this repository and nothing was removed from the database. They are a safety copy, not yet a data source: ASTR still reads prices from its own database. Reading history from external storage on demand (a private file or bucket address held as a secret, the way API keys are) is future work and must be built and verified before any market-history cleanup.

## Independence checklist in execution order

1. **Verify ownership and destination.** Identify the owner's GitHub repository and Vercel project/domain; identify the owner-controlled Supabase destination and verify its data inventory separately. Existing credentials and historical records must be preserved. Never assume two databases contain the same archive.
2. **Verify deployed source.** Match the GitHub revision to Vercel's deployment and graph exports. Current `vercel.json` specifies `bun run build:dev` and `dist`; the graph is static and needs no browser database credentials.
3. **Inventory the current backend.** Include tables, policies, auth, storage, functions, schedules, secrets and dependencies. Full backend export is separate from GitHub source sync. Use Lovable's database export controls for a full export; repository migration files do not contain live rows or storage objects.
4. **Prepare the owner-controlled backend.** Apply reviewed schema/policies; migrate the necessary saved results, formula versions, references, trade histories and required evidence. If market history is moved, compare row counts, date/ticker coverage and immutable record reconciliation first. Do not delete the source to make room prematurely.
5. **Configure destination credentials privately.** Existing code reads `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` on trusted runners plus Alpaca market-data credentials and `CRON_SECRET`. Use destination-owned credentials, server-side only. Lovable Cloud's service-role key and database password are not available for handoff; never expose or embed secrets in frontend code, documentation or GitHub history.
6. **Verify schedules and bounds.** Repository definitions contain Vercel Cron at 21:30 UTC and a GitHub daily-bar backup at 22:30 UTC on weekdays. Exchange-calendar completion gates determine actual eligibility. Definitions do not prove active jobs. Check execution duration and current free-account entitlements; the Vercel function's `maxDuration: 300` setting does not guarantee that allowance on a free plan.
7. **Finish continuous research independently.** Current scripts and saved historical graphs do not establish automatic daily refinement or new trading decisions. Schedule bounded deterministic research jobs on GitHub/Vercel, retain immutable outputs, expose missing-data gates and verify that no Lovable/AI endpoint is required.
8. **Verify before switching.** Test static graphs, exports, private write permissions, auth if needed, idempotent sync and failure handling against the destination. Compare saved results and input fingerprints. Only then point the personal site and trusted jobs to that destination.
9. **Apply separately approved retention.** Audit exact categories and bytes, preserve permanent formula/P&L/history evidence, and redesign archive-refilling jobs before removing approved raw data. Hosting migration and deletion are separate decisions.

No cost, migration, account-ownership or whole-system runtime-independence completion is claimed without checking those external accounts. Remaining external checks require the owner's GitHub repository, Vercel deployment/settings and destination account details; no credential value should be pasted into chat. No migration is needed merely to serve the already-working static graph; first determine where the trusted data-writing jobs actually connect.

## Sources

- Project URL lookup and standard connection list, December 13, 2026.
- Owner-supplied Vercel URL, HTTP 200 check and browser test of all seven researchers and C&E history, December 13, 2026.
- Repository: `vercel.json`, `package.json`, `api/market-data/daily.ts`, `.github/workflows/daily-bars.yml`, `.github/workflows/sports-intraday.yml`.
- Current Cloud read-only inventory; not a query of an owner-controlled external Supabase project.
- [Lovable external deployment guide](https://docs.lovable.dev/tips-tricks/external-deployment-hosting).
- [Lovable Cloud costs](https://docs.lovable.dev/introduction/credits-and-usage#cloud-costs).