# Research Researcher

**Owner direction: December 31, 2026**  
**Status: Steps 1–3 built January 2, 2027; remaining implementation and operational verification pending.**

Related: [Master Master Blueprint](ASTR_MASTER_MASTER_BLUEPRINT.md), [Researcher Google](RESEARCHER_GOOGLE.md), [Phase 3 build task #7](https://github.com/immarkeith/markeithastr/issues/7).

## 1. Role

> "this research researcher would be the one that pulls the market every 15 minutes from Alpaca"

> "that would be the one that pulls the sports DB stuff ,that would be the one that pulls new stuff"

The Research Researcher is ASTR's dedicated data-collection role, serving all seven stock-research departments: Day-2-Day, Sports, Popular, BYOB, Short-Term Spike, Long-Term, and Consumer & Entertainment. It coordinates existing collection workers and shared evidence; it does not replace the departments or make trading decisions. Each department can access the collected information without duplicating API calls.

## 2. Rate-based collection

> "and it does it specifically based on a rate ,not necessarily based on a need"

> "So it'll pull the information no matter what"

Collect proactively rather than waiting for a particular researcher to request evidence. Target a 15-minute refresh for relevant APIs, including weekends and holidays when new source information is available. Use the highest sustainable useful collection rate permitted by each provider, spreading requests across available windows and continuing through the ranked backlog. Do not repeatedly request identical information simply to exhaust a quota.

Preserve full-market Alpaca 15-minute collection on trading days, the 4:30 PM Eastern post-close pass, and Saturday 7 AM Eastern review. Protect these existing workflows from competing news and historical backfill requests. Keep prices and evidence distinct.

## 3. API limits

> "if you don't have the -very specific limits, if all you have is just that, like you said ,60 a second or 60 a minute, whatever that is ,then let's just work with that"

> "if we hit a limit later on, then we'll work from there 'cause we'll know for sure what the limit is"

Use published provider limits or previously observed limits as the initial authority. The owner no longer requires a separate test solely to confirm a published plan limit. Record the applicable plan, non-secret credential identifier, limit, time window, evidence/provenance, effective date, and any subsequently observed throttling. Unknown additional limits remain unknown, not unlimited.

| Provider | Initial scheduling basis | Qualification |
| --- | --- | --- |
| Alpaca Market Data and Alpaca News | 200 requests/minute shared | December 31 diagnostic observed 200 limit, remaining 199 then 198, restored after 65 seconds; exact reset semantics not established |
| Finnhub | Free plan: 60/minute, maximum 30/second | Published-plan basis; Finnhub was not in the December 31 diagnostic, which tested NewsAPI |
| TheSportsDB | Free plan: 30/minute published; ASTR paces at 15/minute | Refused requests at about 24/minute on January 2, 2027, so the published figure is a ceiling, not a safe pace |
| SEC EDGAR | Maximum 10 requests/second; ASTR paces at 5 | Published fair-access ceiling; use declared User-Agent and efficient incremental access |
| Google Drive | Applicable project/user quota units and storage allowance | Archive service, not evidence provider; diagnostic did not disclose API quota |

Sources for implementation verification: [Finnhub](https://finnhub.io/docs/api), [TheSportsDB](https://www.thesportsdb.com/docs_api_guide.php), [SEC](https://www.sec.gov/about/developer-resources), [Google Drive](https://developers.google.com/workspace/drive/api/guides/quotas). Diagnostic: `ASTR_API_quota_20261231T122504Z.json` in ASTR Market Data Archives.

Use a centralized protected limiter across all workers sharing credentials or quota buckets. Honor throttling, Retry-After, and provider terms; record newly discovered restrictions and recalculate the schedule. Do not automatically raise caps, assume a daily allowance from a minute limit, or purchase additional capacity. Preserve existing quota protection and schedule-review rules, with published limits now accepted as evidence. Finnhub is intended to replace NewsAPI, not add a duplicate news pipeline.

## 4. Evidence collection priority

> "the research researcher would -look at all the qualified stocks .And then start just strictly from the top of the list"

> "Don't force anything"

Build a shared queue from the qualified stocks of all seven departments, retaining their department associations. Use the full underlying qualification score, not rounded display percentages. For example, 95.7839% ranks above 95.7832%. If departmental scores are not comparable, do not invent a cross-department score; preserve their rankings pending a defined comparator. Deduplicate stocks and evidence, preserve guaranteed list coverage, and continue through the ranked list as the API budget allows rather than repeatedly starting at the top.

Look for real available news, filings, corporate announcements, sports scores, athlete/team/company/product relationships and other relevant events. For example, for a highly ranked Nike stock, relevant Kevin Durant contract or performance news may be collected if supported by a source. Do not invent an event, a stock relationship, or an effect on sales. Record provenance and separate documented facts from hypotheses.

## 5. Saturday review and retention

> "Every Saturday, it basically say like, is this article or whatever it is"

> "useful ?And if none of the researchers could use it ,then we delete it. We don't worry about migrating it"

Keep newly collected non-price evidence in temporary weekly storage. During the Saturday review, check for missed useful information and have all seven departments assess each item for use or demonstrable research/backtest relevance. If at least one department finds it useful, migrate it to the shared evidence archive. If all applicable assessments confirm it is unnecessary, delete it without migration. A failed assessment, unknown relevance, or archive verification failure is not a deletion authorization. Preserve evidence required for reproducible results, a minimal audit record, and deduplication identifiers. Verify retained archive records before pruning; test in dry-run before enabling deletion. Existing stock retention rules remain separate.

## 6. Three archive collections

> "in July next year, when a researcher needs to backtest , they will look at all three of those files"

Maintain three logically separate searchable collections:

1. **2020–2026 stock history:** existing historical stock and intraday archive. Preserve original feed identities, resolutions, and data integrity; consolidation is a separate existing task.
2. **2027 stock history:** stock data collected from January 1, 2027 onward, with the current-year collection continuing annually.
3. **Events archive:** separate shared non-price evidence from SEC EDGAR, TheSportsDB, Finnhub, Alpaca News and other approved sources. Search by ticker, company, entity, event and topic across all years, without limiting it to a particular annual file. Retain event date, original publication/availability date, first-seen date, source and stable identifiers for point-in-time research. Store only content allowed by provider terms.

These are the three logical data sets the owner wants; physical partitioning or indexes may be used if needed for reliable storage and access. All departments must be able to retrieve relevant records across all three collections, plus live data, when backtesting in July 2027 or later. Backtesting must not use information unavailable at the simulated decision time.

## 7. Implementation and acceptance checklist

**Step 1 built January 2, 2027:** `src/news-evidence/limit-keeper.ts` is the shared request gate for Alpaca News and Finnhub. It uses the protected quota record (observed or cited published), does not expire observations automatically, reserves Alpaca capacity for prices, enforces each worker's request ceiling and spacing, and honors `Retry-After`. The Saturday Alpaca ceiling is 80 requests per UTC day, not 80 across the whole lookback. Owner-account job verification remains open.

**Step 2 built January 2, 2027:** `src/news-evidence/queue.ts` builds the shared evidence queue and `scripts/researcher-daily.ts` saves the latest completed review's queue to `data/research/queue.json`. Qualified decisions carry their full formula scores; Sports uses its saved curved qualification grade. Each frozen version has its own ranked lane, so no cross-department or cross-version comparator is invented. The Sports, BYOB and Consumer & Entertainment guaranteed lists are always included. Finnhub selects up to 120 additional ranked companies per run, deduplicating shared tickers. Private append-only `research_queue_states` records save each provider's lane positions; only a complete batch advances them, so a failed or partial batch is retried. This is evidence collection only and does not cap price collection or change any trading rule.

**Step 3 built January 2, 2027:** `scripts/company-evidence.ts` (workflow `company-evidence.yml`, manual start, check mode by default) collects two sources on their own limits. `sec.ts` reads each company's SEC filing list for the guaranteed lists plus the ranked batch and saves 8-K, 10-Q, 10-K and their amendments from the last year to private `sec_filings`: metadata and links only, one record per accession number and company, with filing, SEC acceptance, report and first-seen times kept apart. `sports-schedule.ts` reads eight leagues from two days back to a week ahead into private `sports_schedule_evidence`; a changed time, status or final score is a new revision and live scores are never saved. The free plan returns at most three games per league and day, so this is a sample. Neither source is connected to any formula or to automatic Sports discovery. Historical use must require the first-seen time, or for filings the SEC acceptance time. Migration `0034`.

- [ ] Inventory existing adapters, workers, protected quotas, API credential availability, and archive indexes without exposing secrets.
- [x] Add central quota enforcement with observed or cited published limits, reserved capacity, request ceilings and Retry-After (`src/news-evidence/limit-keeper.ts`).
- [x] Add a resumable ranked queue, source deduplication, incremental checkpoints and shared evidence (`src/news-evidence/queue.ts`, `research_queue_states`).
- [ ] Prove concurrent Alpaca price/news collection respects the shared cap and current market collection is not interrupted.
- [ ] Verify provider refresh rates, coverage, ranking, and handling of newly observed limits with bounded dry-run requests.
- [ ] Verify Saturday all-department relevance review, archive integrity and safe deletion rules in dry run.
- [ ] Verify point-in-time backtest retrieval from all three archive collections.
- [ ] Enable live collection and retention only after verification.

This document records the owner's direction and implementation safeguards; it does not itself activate a workflow, merge archives, change production, or delete data.
