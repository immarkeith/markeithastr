# ASTR — Master Master Blueprint
Consolidated December 30, 2026 (Eastern). Newest explicit owner decision wins. All consistent requirements remain active, including incomplete ones. Conflicting older instructions stay in section 3. Partial work belongs in section 2. Code existence is not proof of successful execution. Original documents remain intact. This checklist is based on the 15 original Markdown files at commit 324e070ee37081cfed3abfcd8d1d4f7b1caadb2a, later UI visibility document, root roadmap and December 28–29 execution audit. It is a consolidation, not a fresh test of every feature or permission to delete data or trade.

## 1. Already done
### Foundation and data
- [x] Shared authentic OHLCV foundation, exchange calendar/holidays/early closes, unique keys, pagination, idempotent writes, exact-date recovery command, gap and run audit. Verified no-bar and unresolved failures remain distinct. Initial historical baseline 3,247,828 bars, 2,417 tickers. (D01,D08)
- [x] GitHub, Vercel and Supabase in use. Production visual commit 3b3c97e verified. Saved graph exports and reviewed deterministic research paths exist. Full runtime independence still needs audit. Historical Lovable storage figures are not current Supabase figures. (D02,D16)
- [x] Archive-backed data reader: Drive checksum and coverage verification, deduplication, conflict rejection, bounded cache, continuation and archive-only reading. Original mixed archive preserved. (D01)
- [x] OAuth Drive access-test/dry-run, weekly archive machinery, immutable monthly intraday parts, qualification timestamps, verified readback and cleanup guards. Separate historical recovery workflow, raw yearly archive format, corporate action and universe files. Dec 28 policy reports raw history saved and verified; future full coverage not proven. (D01,D09)
- [x] Raw SIP daily history Jan 2 2020 onward, IEX daily cross-check July 27 2020 onward, separately labelled. Delayed SIP and full-session close reconciliation built; latest five SIP sessions compressed in private storage. (D09)
- [x] Universal 15-minute collector, retention screen, attempt/status records, after-close completeness check, storage warnings, archive reader and chart aggregation. Reliable live collection not proven. (D01,D09)
- [x] All seven departments saved daily results Dec 28 and 29: [Monday raw](https://github.com/ImMarkeith/MarkeithASTR/commit/1219504e4e23f6b551f46e12f44b8440702b2a10), [Monday review](https://github.com/ImMarkeith/MarkeithASTR/commit/0576d1972089cca1bc1770e15217814ad1e2ebbe), [Tuesday raw](https://github.com/ImMarkeith/MarkeithASTR/commit/e07df7c56e74edf42ff700633d9fc7e824928119), [Tuesday review](https://github.com/ImMarkeith/MarkeithASTR/commit/324e070ee37081cfed3abfcd8d1d4f7b1caadb2a). Monday raw 10:28 PM ET, Tuesday raw 8:41 PM ET. A later duplicate skip does not invalidate earlier success.
- [x] API diagnostic/report workflow exists. Documented access: IEX live and delayed SIP allowed; recent SIP refused. Protected limit enforcement remains unfinished. (D07,D10)
### Researchers
- [x] Seven active independent departments and 13 saved formula versions: six V1/V2 pairs plus Sports continuous V1. All Experimental at last documented raw baseline. Stateful hypothetical replays, one open position per stock/version, costs, stop/checkpoint handling and decision records. (D05,D06,D09)
- [x] Universal-v3 grading, discovery, missed moves, earlier-exit review, 21/42-session and repeated-qualification audits, stock-level coverage comparison, forward outcomes and department/Lead reports. Forecast scoring helper exists, actual explicit forecasts do not. (D07,D09)
- [x] Six V2 candidates independently reconciled and appended beside V1. Immutable formulas, histories, curves and ranked summaries. Earlier all-at-once 14-test report retracted; overlapping windows are not trades; previously examined 2024–26 history is not fresh validation. (D05,D06)
- [x] Raw daily study through Dec 24: 15,329 stocks, 1,755 sessions, 13 unchanged versions. BYOB V1/V2 +1.92%/+1.75% average on owner-selected stocks; Popular positive on old universe, negative on new stocks; no whole-market version passed on new stocks. All Experimental. (D09)
- [x] Intraday watcher built for moves and stop touches, NOT full entry/exit/learning. Saturday hindsight audit built, first scheduled automatic run Jan 2 2027 not yet verified. (D09)
- [x] Historical holding benchmarks saved; not trading thresholds or independent success probabilities. (D03)
### Sports
- [x] 14 independent research storage categories plus immutable cleanup audit, service-only access/RLS, deterministic keys, snapshots, decimal precision, no cascades, permanent P&L. Cleanup capability is not deletion approval. (D15)
- [x] Starter source ingestion, cited facts and commercial observations, identity helpers, marquee calendar (61 secondary-date milestones), ticker-transition warnings and truncation reporting. Historical availability and operative rights remain incomplete. (D13,D14)
- [x] Event V0 four-control mathematical replay and inheritance; five initial DIS candidates evidence-blocked, 11 audit records, no event P&L. Separate continuous 100-stock starter baseline: breakout/pullback, learned horizons and ATR stops; v1 −57.04% net, PF 0.512, 105 marked trades/nine excluded. Saved P&L graph. Automatic discovery/paired workflows exist; effectiveness not verified. (D11,D12,D14)
### Interface
- [x] Research Lab Top Performers/seven departments and version graphs; Home/Analyze placeholders, Settings, ticker. Dec 30 visual-only update uses original artwork and adapted layout, current graph logic/ticker contents preserved. AI Engineer hidden, not deleted. Separate data-free [ASTR Classic](https://astr-classic.vercel.app) deployed as reconstruction, not exact historical execution; owner accepted it as close enough and left hamburger menu unchanged. (D16)

## 2. Still needs to be done — active requirements
### A. Market collection and truthful execution
- [ ] Start 9:30 AM ET on exchange days for opening screen; first completed 15-minute bar at 9:45. Attempt entire available market every 15 minutes through actual close. Calendar/DST/early closes; no holiday pulls. Record expected/actual coverage, failures, verified absences and budget pauses. Separate collection from qualification and retention; no arbitrary stock cap. (D01,D09,D10)
- [ ] Guaranteed Sports, BYOB, C&E, benchmark and relevant held names; inclusive recurring full-market screening, retain qualified stock through close, record first qualification time/reason. Recover earlier same-day bars without backdating. Current retained-only IEX storage is not full-market temporary coverage. Design staging within verified free capacity. (D01,D09,D10)
- [ ] Repair live schedule: Dec 28 zero recorded successful market-hours intraday attempts, 45,718 bars across 2,394 stocks ultimately saved; Dec 29 two attempts, 46,673 bars across 2,397 stocks. Both had 26 distinct intervals, not proof every ticker was complete or every interval live. Diagnose scheduler/queue/runtime and verify next sessions. Recover missed intervals without blocking next pull.
- [ ] IEX live completed interval; same run previous eligible delayed SIP whole-market interval. At 4:30 PM ET full SIP reconciliation and raw daily extension. After-close backup idempotent. Never mix IEX/SIP prices or add volumes; preserve source, coverage and resolution, no fabrication. (D09)
- [ ] Each successful new pull triggers applicable researchers; completed bars only, unfinished daily close never final, no duplicate update with no new data. Next update catches all unprocessed bars; historical backfills separate. Independent collection/research success records and retries, measurable completion. Fix maximum call stack error in [Dec 29 run](https://github.com/ImMarkeith/MarkeithASTR/actions/runs/52655978969); large spread in researcher-session.ts is a plausible cause, not reproduced. Warning-only handling must not report research success. Research never blocks collection. (D09)
- [ ] Automate exact-stock/session missing-data recovery inside applicable research paths; distinguish data-forced hold and formula decision. Validate alternative provider before use, no invented data. Preserve raw identity and corporate actions. (D01,D05)
- [ ] Verify runtime independence, owner destination, trusted secrets, permissions, scheduler execution and actual provider free capacity. No automatic paid upgrade. (D02,D08)
### B. Saving, schedules and self-auditing
- [ ] Saturday 7 AM ET start audit BEFORE migration/deletion. Compare expected full-market session coverage against collected data; replay SIP screens at 15-minute steps; record confirmed, wrong, missed and not-looked-at names and subsequent results. Recheck missing stocks against applicable researchers, recover qualifying data; unresolved is not nonqualifying. Build guaranteed pull list from research/news/Sports. Threshold experiments are new reviewed versions. (D01,D09,D10)
- [ ] Repair actual ordering: backup scheduled Saturday 7 AM ET, research screening/deep review 18:00 UTC (1 PM EST / 2 PM EDT). Gate migration on verified research audit; Sunday prep safety/catch-up. No premature cleanup if audit fails. (D01,D07,D09)
- [ ] Whole-market temporary weekday staging; weekly retain and migrate qualifying live/hindsight data. Dispose of nonqualifying temporary data only after audit and safe evidence disposition. Maintain 30-calendar-day original IEX DB working window; delete matching retained rows only when older than 30 days and Drive copy verified. Exact staging/cleanup distinction needs implementation. Full-market SIP latest five sessions private files, older qualified weeks Drive. (D01,D09,D10)
- [ ] Preserve monthly immutable intraday parts, counts, checksums, exact readback, late-bar supersession; original mixed daily archive read-only; continuation through Dec 31 2026 and 2027+ separately, raw archives by year/feed. Check OAuth consent, refresh token, permissions and available Drive space; no daily price deletion by backup. (D01)
- [ ] Chart 15-minute latest 90 days, hourly through one year, daily thereafter; custom ranges load authentic archive and aggregate, no duplicate stored hourly bars. Chart resolution is not input retention. (D01,D09)
- [ ] Verify actual storage limits (last documented warning 350 MB, stop 430 MB) and warning/weekly archive interaction. Never shorten protected window. Nightly and weekly self-audits, visible actual last/next pull, missing coverage, recovery and unresolved failures. (D01,D10)
### C. API and news
- [ ] Inventory each provider/key/purpose, actual quota, reset and coverage. Minimal diagnostic requests, protect ongoing backfill. Alpaca News first, news quota separate from price. Unknown limits remain unknown; honor actual refusals, do not invent quota. (D10)
- [ ] Persist verified key identity (not secret), provider, test date and limits as protected records, enforce in every caller. No code/settings override. New test only way to revise verified limit; changed key/provider or lower quota blocks affected work until verified schedule recalculated and confirmed. Preserve current distribution baseline rather than silently inventing new strategy. (D10)
- [ ] Daily stock/news check and Saturday lookback. Comprehensive fixed-list department monitoring; Popular deeper checks based on approved scale (threshold unresolved). Every department monitoring sports-linked names uses relevant sports/news evidence. Shared data, independent research. (D10)
### D. Research and continuous learning
- [ ] Real 15-minute entry/exit and learning engine starting Day-2-Day, then applicable departments. Finest authentic data: 15m, hourly aggregation, daily fallback; calibrate weights, none fixed approved. Daily context and finer timing; no duplicated evidence, lookahead, mixed feeds. Separate corporate actions; split-crossing trades set aside, Sports explicitly split-adjusted copies allowed. (D09)
- [ ] Explicit forecast before entry: stock, direction, target size, sessions. Predictive accuracy (direction/target/miss), win rate after costs and profitability separate. Until forecasts exist, not measured. (D07,D09)
- [ ] All 14 tests per department: variables, combinations, thresholds, factor weights, wins, losses, missed opportunities, early exits, late exits, holding periods, bull/bear/sideways, sensitivity, chronological retest, final stateful replay. At least three meaningful development cycles if data supports, not forced profitability. Remaining weight/sensitivity, trade autopsies, Sports sweeps and cycles unfinished. (D05,D06)
- [ ] Five-year chronological walk-forward on standardized raw history where available; freeze version, input hash, split/maturity dates, costs and criteria before validation. Old examined data development only. Independently reconcile, genuinely unseen forward results before promotion. No real trades. (D05,D09)
- [ ] Universal-v3: 10% annualized net holding-time hurdle (252 sessions, provisional), positive average and combined P&L, PF>1; top 20% excess over hurdle second check only. 30 finished trades for grade; report from first with Wilson 95% range; 5 unseen stock outcomes preliminary, 30 stronger. Audit 21/42 sessions and 3 separate qualifying occasions at least 5 sessions apart. Half-reference discovery floor, learned stock floor only lower and above cost+hurdle; faster moves and 3+ rising closes. Not research exclusions. (D07,D09)
- [ ] Preserve stock-level leading version unless replacement has >=30 unseen results, positive net/PF, matches or beats win rate, average result, average loss and worst loss, or passes joint comparison (low likely mean beats holder mean, higher excess return, PF no lower, losses <=10% larger, higher return per loss). Close calls keep both. Retire only every stock covered plus new coverage; archive never erase. Lead compares without blending or changing formulas. (D07)
- [ ] Every successful pull updates research; evaluate misses and exits, propose/backtest new immutable version when evidence supports. Protect formulas, ranked summaries, provenance, exact trade histories, P&L, costs, stop paths and exclusions. Intermediate log cleanup only approved after verification. Separate retrospective/hindsight and prospective results. (D05,D06,D07)
### E. Individual departments
| Department | Active objective / remaining work | Starting checkpoint; review reference |
|---|---|---|
| Day-2-Day / All-Market Intraday Profit | Entire market; preopen, gaps, reversal/continuation, volume, catalysts, remaining profit, actual entry/exit. Build 15m engine first; never overnight. | Same session; +3%/1 session |
| Short-Term Spike | Entire market; greatest return per unit time, oversold and rising stocks, stacked gains, post-sale double-duration review. | 3 calendar days; +10%/5 sessions |
| BYOB | NVDA AMD MU DELL LRCX SHOP AVGO ASML ANET KLAC STX LITE FTNT MRVL AMAT; individualized BUY/HOLD/SELL and holding time, mature outcomes, independently validate shared evidence; historical news/fundamentals coverage. | Learned; +10%/10 sessions |
| Long-Term | Sustained appreciation 1–9 months; fundamentals/trend/resilience, correction vs deterioration, exits. Official weights unconfirmed; reduced-data score not full formula. | 3 calendar months; +25%/63 sessions |
| Popular | Full market; separate attention and price timelines and entry/exit scores; lifecycle, volume proxies, news and threshold discovery. | 3 calendar weeks then adaptive; +15%/15 sessions |
| Consumer & Entertainment | Relevant consumer and entertainment names (57 in current registry); demand/brands/releases/earnings/seasonality and authentic historical evidence. | 1 calendar week; +8%/5 sessions |
| Sports | ~100 starter not cap; continuous technical behavior plus optional catalysts; role/league/event/stock learning. Replace flat +0.25% gate with scaled hurdle in new version. | Learned; +15%/21 sessions |

Checkpoints are evaluations not mandatory sales except Day-2-Day. Healthy positions may extend; protective ATR stop ratchets and never loosens, gaps can fill worse. Calendar/session units distinct. Exact parameters need testing, saved versions remain unchanged. (D05,D06,D07,D09)
### F. Sports, relationships and events
- [ ] Complete official historical multi-league coverage, historical public availability, effective-dated company/athlete/team/venue/broadcast and commercial ties, amendments and terminations, predecessor ticker/price coverage. Ownership differs from sponsorship. Preserve actual identity, no spliced returns or assumed causal impact. (D13,D14)
- [ ] Event V0 role→league→event inheritance, learned context horizons, four controls (own history, market, peers, matched non-event periods), earnings/news confounders. Genuine evidence-qualified event replay and independent P&L reconciliation; continuous technical baseline remains. (D11,D12,D14)
- [ ] Blind historical discovery and separate paired real-time/hindsight studies; freeze sources first, no example seeding, distinguish misses from unknowable facts. Detect material contract changes (hypothetical Kevin Durant–Nike termination) independently. Verify discovery coverage and outcomes rather than green job only. (D14,D09)
- [ ] Shared calendar daily expandable NBA/NFL/WNBA/MLB/college basketball/General News & Events; routine games retained in sport categories, material general news selective. Canonical event with multiple memberships, source, time, announcement/publication/first-seen/availability, status, affected stocks and submitting researchers. Every department can independently discover and submit/read; no duplicate weighting. (D09)
- [ ] Verify core fields date/timezone, league/event, teams, scores/status, venue, broadcaster, stage; optional athlete performance/MVP and team data, explicit missing fields. Test evidence-backed athlete commercial associations and returns/volume with controls, no assumed causal effect. Verify source and effective dates before new ingestion (currently paused); proposed SportsDB 25/min under assumed 30/min is not verified. (D09,D10)
- [ ] Complete Sports version evolution, continuous evidence-based universe expansion, event/technical audits, storage and retention review. Preserve separate prospective/historical outcomes and immutable P&L; graph P&L only unless owner changes. (D11–D15)
### G. UI and documentation
- [ ] Keep current backend, old Nov 29 visual reference only, current ticker contents and graph logic. Review page by page, simplify or hide only as directed. Track off-list; delete only on explicit approval. Menu unchanged for now. (D16)
- [ ] Verify Settings notifications, system warnings/recommendations, self-audit/self-healing, action required and frontend status accuracy. Placeholder does not mean connected. 
- [ ] Maintain this master checklist against evidence; retain original documents. Root roadmap stale checkboxes require separate reconciliation, not silently edited here.

## 3. Conflicts with current strategy
| Earlier instruction/claim | Current direction |
|---|---|
| Live real buy/sell engine, old allocations and single real purchase | Paper research only. (D04,D09) |
| Old Trend/Contrarian/Consistency/Growth/Risk/Skeptic roster or five-department focus | Seven current departments, Lead compares without blending. (D04,D09) |
| One daily pull, held-only five-minute, Sports 7-day/30-day intraday stores | Full-market attempts 15m, latest feed/retention policy. (D01,D04,D12,D09) |
| Qualified-only collection as complete plan | Temporary full-market collection, separate qualification and weekly retention. (D01,D10) |
| 90-day raw DB, stored hourly or automatic consolidation deletion | 30-day DB, verified Drive archive, separate chart aggregation. (D01,D09) |
| Saturday migration before research audit | Audit first, then verified migration. Actual workflow conflict remains. (D07,D09,D10) |
| Mixed archive/IEX daily as primary training | Raw SIP authoritative, IEX live provisional, never mix. Original preserved. (D01,D08,D09) |
| Active-universe purge or early cleanup for capacity | No unapproved permanent deletion; safe temporary disposition and verified aged cleanup only. (D01,D05,D06,D15) |
| Five unseen results displace formula, win rate equals predictive accuracy, older universal rules | Universal-v3, 30 unseen, explicit forecasts and coverage protection. (D07,D09) |
| Sports flat +0.25% gate or claimed approval | New scaled-hurdle version; old baseline immutable, Experimental. (D05,D09,D12) |
| Marquee dates only, scores unnecessary | Shared calendar retains routine games/scores, material general news, athlete/company events; new pulls pending source verification. (D09,D14) |
| Earlier preferred holding lengths, fixed stops/hold contracts | Latest checkpoints and adaptive exits, same-session exception. Historical benchmarks not trading rules. (D03,D06) |
| All 14 tests passed, overlapping windows as trades, 2024–26 untouched validation | Retracted; stateful replay and fresh evidence. (D05) |
| AI Engineer integration / old trading UI | Current ASTR with old visuals only; AI Engineer hidden, not deleted. (D04,D16) |
| Historical Lovable inventory as current fact | Verify current actual accounts and storage. (D02) |
| Earlier fixed UTC/cancellation schedules | Eastern exchange schedule; reliability/concurrency still requires repair. (D01,D09) |
| Assumed/editable API quotas | Protected verified records, unknown limits explicit, test and schedule confirmation. (D09,D10) |
| Historical event V0 finite cash versus current uncapped research | Preserve old methodology/results; new event version must distinguish/reconcile before comparing returns. (D11,D09) |
| No deletion vs temporary weekly nonqualifier disposal | Permanent evidence and retained 30-day window protected; exact temporary staging/cleanup criteria unresolved. (D01,D10) |

## Source index (all original 15 plus later UI file)
| ID | Document | Scope |
|---|---|---|
| D01 | [ASTR_ARCHIVE_DATA_SETUP.md](ASTR_ARCHIVE_DATA_SETUP.md) | Collection, archive, recovery, OAuth, retention |
| D02 | [ASTR_DEPLOYMENT_OWNERSHIP.md](ASTR_DEPLOYMENT_OWNERSHIP.md) | Ownership, independence, security, historical inventory |
| D03 | [ASTR_HOLDING_BENCHMARKS.md](ASTR_HOLDING_BENCHMARKS.md) | Exact historical benchmarks |
| D04 | [ASTR_MASTER_BLUEPRINT.md](ASTR_MASTER_BLUEPRINT.md) | Original strategy, historical live engine and roster |
| D05 | [ASTR_RESEARCHER_EVOLUTION.md](ASTR_RESEARCHER_EVOLUTION.md) | Refinement, corrected studies, remaining tests |
| D06 | [ASTR_Researcher_Formulas.md](ASTR_Researcher_Formulas.md) | Objectives, exact saved formulas, checkpoints |
| D07 | [ASTR_UNIVERSAL_RESEARCHER_RULES.md](ASTR_UNIVERSAL_RESEARCHER_RULES.md) | Universal-v3 |
| D08 | [MARKET_DATA_FOUNDATION.md](MARKET_DATA_FOUNDATION.md) | Data foundation |
| D09 | [RESEARCHER_DATA_RESOLUTION.md](RESEARCHER_DATA_RESOLUTION.md) | Latest feeds, resolutions, exact executable formula tables, events inventory |
| D10 | [RESEARCHER_GOOGLE.md](RESEARCHER_GOOGLE.md) | Owner API/weekly audit requirements |
| D11 | [SPORTS_BACKTEST.md](SPORTS_BACKTEST.md) | Event replay controls and evidence gates |
| D12 | [SPORTS_CONTINUOUS.md](SPORTS_CONTINUOUS.md) | Technical baseline and graph |
| D13 | [SPORTS_HISTORY.md](SPORTS_HISTORY.md) | History, relationships, ticker evidence |
| D14 | [SPORTS_RESEARCHER_ROADMAP.md](SPORTS_RESEARCHER_ROADMAP.md) | Sports phases, paired tests |
| D15 | [SPORTS_STORAGE.md](SPORTS_STORAGE.md) | Private storage, immutable evidence |
| D16 | [ASTR_UI_VISIBILITY.md](ASTR_UI_VISIBILITY.md) | Visual-only redesign and reversible visibility |

Supplement: [root roadmap](../roadmap.md), [research evidence](research-evidence/README.md). Detailed historical tables, exact saved parameters, evidence and source inventories remain in linked originals; this is not a verbatim reproduction. Unresolved decisions are labeled rather than guessed. No code or original document is changed.
