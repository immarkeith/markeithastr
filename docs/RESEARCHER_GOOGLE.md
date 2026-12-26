# Researcher Google — ASTR shared intelligence plan

Owner discussion: December 25, 2026. Living design document; not implementation authorization. Exact API schedules and thresholds remain open.

## Purpose
Give researchers access to broad, relevant external information about the stocks they monitor, beyond price and volume. Researchers remain independent in interpretation and formula decisions but share collected evidence. ASTR should collect once and reuse across departments rather than spend duplicate API requests.

## Monitoring requirements
- Sports: comprehensively monitor every stock on its monitored list, not just holdings or BUY candidates. Check company news, sports scores/results, schedules, athletes, teams, sponsorships and other relevant developments. Map events to associated stocks using documented relationships; distinguish team, athlete, sponsor, broadcaster and other commercial exposures. Test associations rather than assume a result causes a stock move.
- BYOB: comprehensively monitor every stock on the owner-defined list, using all relevant available sources.
- Consumer & Entertainment: comprehensively monitor every stock on its monitored list, including relevant company, consumer and entertainment developments.
- Popular: dynamically rank stocks using its trend/attention criteria. Once a stock reaches a sufficiently high rank or score, perform a comprehensive intelligence check across relevant APIs. Exact threshold, ranking scale, refresh cadence and budget are not yet decided.
- All researchers, including Long-Term and other departments: if a monitored stock has a relevant sports connection, use sports and news information even if the department is not Sports. Apply the same principle to other relevant subject areas. No additional blanket full-monitoring requirement for other departments has been finalized.

## Shared collection
Example: Sports discovers Nike-related news involving Kevin Durant. Long-Term or another department can reuse the same source evidence without another identical external request, while reaching its own conclusion. Store source, ticker/entity associations, publication time, first-seen time, update time and provenance. Deduplicate requests and records; refresh when stale or when a material update is needed. Maintain a central per-provider quota and prioritize relevant requests. Keep historical information availability separate from hindsight.

## API inventory and constraints discussed
These are planning figures, not a fresh account-entitlement verification.
| Source | Status | Discussed limits / purpose |
|---|---|---|
| Alpaca | Existing integration | 200 market-data requests/minute commonly documented for basic plan; live IEX coverage; prices, volume, history, calendars, corporate actions. |
| SEC EDGAR | Documented in project; no key required | 10 requests/second fair-access ceiling; filings and fundamentals; identify client. |
| TheSportsDB | Existing code and documented key | 30 requests/minute discussed, verify current plan; ASTR season endpoint flags 15-event cap; schedules and results. |
| NewsAPI | Previously discussed; installed key unverified | 100 requests/day discussed; free developer plan has delay/history and production-use restrictions; verify entitlement before scheduling. |
| Alpaca News | Candidate using existing credentials | Verify news entitlement, latency, pagination and quota sharing. |
| Finnhub | Candidate, not confirmed installed | 60 requests/minute discussed for free plan; verify terms, coverage and history. |
| FRED | Candidate, not confirmed installed | 120 requests/minute discussed; verify applicable limit; macroeconomic data. |
| Official company/league feeds | Candidate | Source-specific limits and permissions; often no key. |

GitHub code and workflow references do not establish every saved secret or active provider entitlement. Do not store credentials in this document. Confirm actual account access, usage terms, limits, reset windows, response caps and coverage before finalizing the schedule.

## Scheduling principles
Separate external collection cadence from researcher analysis cadence. Comprehensive monitoring means maximum practical relevant coverage within free-tier limits, not calling every API for every ticker regardless of relevance. Daily news monitoring plus Saturday full-week lookback should catch late updates to earlier stories; Sunday can cover new developments and unfinished work. Existing market-data schedule is separate. Exact pull times, Popular threshold, source budgets, freshness windows and additional API selection remain owner decisions. No paid upgrades or code/schedule changes authorized by this document.
