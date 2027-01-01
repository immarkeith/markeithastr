# Phase 3: protected quotas and shared news

## What changes
Alpaca News is the only active news source. Finnhub replaces NewsAPI entirely; the diagnostic reads `FINNHUB_API_KEY` but article collection remains inactive until separate credential, quota and free-usage verification. A successful HTTP request without quota headers is not a verified limit. New SportsDB/calendar source expansion remains held; existing cited local calendar evidence is retained.

The `SIP close reconciliation` workflow has an independent news job after the reconciliation step has succeeded. Research/save failures do not undo a successful reconciliation, and news failures cannot stop prices or overwrite saved research. The news command additionally requires today's actual private SIP completion marker, exchange calendar session and 4:30 PM Eastern clock (including DST and early-close days). No provider news calls happen before these gates. A Saturday lookback follows the successful audit and backup, before the afternoon review.

The news jobs refuse to run while GitHub price collection or recovery is active. The diagnostic also refuses during a conservatively protected weekday 9 AM–5 PM Eastern window, and checks SIP reconciliation jobs. News runs share a concurrency group. This protects GitHub-managed jobs; it cannot prove an independently launched external process is idle.

Each news run fetches unfiltered evidence once, at most 20 pages (1,000 returned articles), stops with 20 requests left in the observed shared bucket, never exhausts or retries a provider error, and reports truncation as unfinished/red. These are operational ceilings, not claims of provider quota or complete market coverage. Re-run a truncated range only after reviewing its limits; no automatic escalation or paid subscription.

Articles use canonical source URL identity and immutable content-revision keys, with provider publication/revision times and database first-seen time. Retrying an identical revision inserts nothing. Sports discovery reads shared records rather than making news/ownership requests. It labels unmatched stored-range coverage unconfirmed; no empty response proves complete historical coverage. The other six departments can read the same evidence through `NewsStore.articles`; their price-only formulas are unchanged and do not automatically weight news.

## Owner deployment required
The editor-connected database is not ASTR's live owner database. Migration `drizzle/migrations/0032_shared_news_and_quota_evidence.sql` creates only empty private evidence tables here. Apply that exact SQL to the database selected by GitHub's existing `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` using the owner's normal SQL migration process before running these jobs. Do not copy price history or stored research into the editor database.

In the owner's GitHub repository, retain existing Alpaca and Drive OAuth credentials. Set/confirm `FINNHUB_API_KEY` in GitHub Actions secrets; it is not configured in this editor environment and no credential value has been read or printed. Never commit it. No new connector, subscription, AI runtime or paid service is required.

Run **API quota diagnostic** off-hours after price/recovery jobs finish. It saves the private Drive JSON and appends sanitized observations to ASTR's private quota table. Then the next successful close reconciliation can collect news. Fresh Alpaca News HTTP 200 plus a numeric observed limit greater than the news ceiling is required, expiring after 30 days. Re-run diagnostic after credential changes; logical credential slots are labels, not secret-derived fingerprints. Reset evidence is recorded as an observation after 65 seconds, not a proven exact rolling-window guarantee. Finnhub stays inactive even after this diagnostic; activation is a later explicitly reviewed change.

The uploaded December 31 report is evidence of its original run, not evidence that a new/different key is verified. It confirmed Alpaca's observed 200 ceiling and shared price/news accounting. Other missing limits remain unknown. It has not been imported into the owner database from this editor.

## Verification
Unit tests exercise clocks/DST/early closes/holidays, successful-reconciliation gating, shared identity/revisions, unknown/stale quotas, request ceilings/reserved capacity, explicit HTTP/save failure and truncation, and inactive Finnhub. Workflow checks do not establish that the owner's deployment is running. Confirm actual diagnostic, first daily news job and Saturday lookback with the private inventory and job summaries before declaring operational completion.

No order endpoints, live trading rules, portfolio holdings, saved P&L, price retention or automatic deletion are changed. Storage writes pause before 430 MB total; nothing is deleted to make room.
