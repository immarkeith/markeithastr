# ASTR researcher evolution review

December 13, 2026. Documentation first: no official V2 module, saved baseline, graph data, broker state or market archive is changed by this review.

## Read this before using the results

The seven V1 baselines are saved experiments. The subsequent chat studies are exploratory candidate research, not seven completed, independently certified V2 strategies. Earlier statements that every researcher completed the protocol or was approved overstated the evidence. No researcher is approved for live trading by this document.

In particular, Sports' reported validation profit factor was **0.943**, with a **−33.2% sum of trade returns**. Improving on a worse baseline does not establish profitable out-of-sample performance. Sports remains **Experimental**. Its more selective seasonal variant also failed (validation PF 0.786).

Numerical results below are deliberately separated into canonical saved baselines, previously reported exploratory results, and calculations checked during this documentation review. A profitable development test, PF above one, or positive full-history result alone is not the repeatable-benefit gate.

## Research order and permanent goals

1. **Day-2-Day:** discover achievable same-session profits; never hold overnight. Study pre-open precursors, gaps, continuation versus reversal, and realistic execution.
2. **Short-Term Spike:** maximize net appreciation relative to time; study one-to-five-session spikes, stacked gains, trend breakouts and oversold recovery. Inspect a double-duration window after sale.
3. **BYOB:** become an individual-stock specialist for the 15 owner-supplied names. Test individualized BUY/HOLD/SELL thresholds and transfer hypotheses independently.
4. **Long-Term:** identify sustained appreciation across one-to-nine months, distinguish corrections from deterioration, and investigate why baseline trades fail or exit early.
5. **Popular:** detect emerging market attention before gains are exhausted; study attention and price independently. Daily dollar volume is a trading-attention proxy, not social popularity or a count of buyers.
6. **Consumer & Entertainment:** study consumer cycles, brands, releases, demand and seasonal behavior; distinguish pre-event anticipation from realized commercial outcomes using cited, historically available evidence.
7. **Sports:** continuously monitor the approximately 100-stock starter universe and expand through verified relationships. Events are optional catalysts, not prerequisites; roles are non-exclusive and time-scoped.

## Starting checkpoints and protective exits

| Researcher | Owner's starting checkpoint | Candidate change, not adopted |
|---|---|---|
| Day-2-Day | Same session | Same-session reversal entry |
| Short-Term Spike | 3 calendar days | Oversold recovery; compare nearby session horizons |
| BYOB | Learned from mature own outcomes | Smoothed history; individualized compounder horizons |
| Long-Term | 3 calendar months | Wider initial ATR stop plus market trend gate |
| Popular | 3 calendar weeks; adapt only from outcomes known at replay date | Price-led protective exits and exhaustion filters |
| C&E | 1 calendar week | 12-session checkpoint under seasonal hypothesis |
| Sports | Learned from mature own outcomes | Pullback specialization and wider ATR stop |

Calendar periods and trading-session periods are distinct. Calendar checkpoints advance to the first exchange session on or after the target date. BYOB's saved 14-calendar-day fallback and Long-Term's unweighted reduced-data score remain disclosed implementation assumptions, not new owner approvals.

A checkpoint is the first evaluation, not a forced sale, except Day-2-Day's same-session rule. Healthy positions may extend. Immediately after exceeding the checkpoint, activate a stricter protective stop that ratchets upward and never loosens; retain the activation date and stop path. ATR multipliers require empirical calibration. Gaps, missing data and daily-bar sequence uncertainty prevent guaranteed fills or profit locks.

## Independent investigation and refinement protocol

Each researcher independently performs all of the following, combining the requested eight investigations with the ten-step specialized protocol:

1. Census profitable historical opportunities by gain threshold and holding duration, including eligible losing and break-even windows in the denominator. A hindsight opportunity is not a tradable signal.
2. Examine stock behavior immediately before winning and losing trades and before missed profitable moves.
3. Study in-trade behavior, maximum favorable/adverse excursion, path, volatility and time to peak.
4. Examine what happens after selling; distinguish protective exits, premature exits and whipsaws.
5. Identify missed opportunities and the exact formula/filter that rejected each one.
6. Investigate recurring failure characteristics and market/sector/regime concentration.
7. Develop revised variables, weights, entries, exits and holding checkpoints as explicit hypotheses.
8. Run chronological walk-forward tests using only information and matured outcomes known at each replay date.
9. Compare behavior across bull, bear, sideways and volatility conditions, allowing no-trade decisions.
10. Share hypotheses with other researchers only with independent recipient validation.
11. Compare candidates against the original baseline on fresh, chronologically separated evaluation data.
12. Retain a candidate only for repeatable out-of-discovery improvements in net performance, risk, drawdown and consistency after realistic friction.

The owner's preference is **at least three meaningful refinement cycles when sufficient development data exists**, not a maximum of three and not a quota of three parameter sweeps. Record the hypothesis, development-only evidence, decision and changes for each cycle. Stop rather than continue tuning merely to force historical profitability.

Freeze one final candidate before opening final validation. Register formula/source and data hashes, split dates, maturity embargo, comparison metrics, cost assumptions and acceptance criteria first. The final validation period is used once, not repeatedly for selection. Long-horizon outcomes must fully mature within their assigned evaluation segment; training can never consume outcomes from the later segment.

If sufficient repeatable profitable evidence cannot be established without curve-fitting, classify the researcher as **Experimental**. Paper qualification is separate from any authorization or readiness for live trading.

## Canonical V1 baseline reference

These numbers are copied from the saved-baseline registry in [the formula specification](ASTR_Researcher_Formulas.md); this turn checked that the six non-Sports researchers still have their 24 permanent database records. Full baseline trade reconciliation was not repeated in this documentation-only request.

| Researcher | Saved V1 net curve return | V1 profit factor | Resolved / unresolved |
|---|---:|---:|---:|
| Day-2-Day | −93.08% | 0.911 | 3,517 / 0 |
| Short-Term Spike | +136.44% | 1.095 | 10,366 / 54 |
| BYOB | +80.16% | 1.173 | 308 / 4 |
| Long-Term | +50.73% | 1.223 | 1,575 / 9 |
| Popular | −6.73% | 1.064 | 4,031 / 39 |
| C&E | −1.30% | 0.968 | 1,974 / 9 |
| Sports | −57.04% | 0.512 | 105 / 9 |

Resolved is not synonymous with closed: Short-Term includes 11 terminal open marked trades. Fixed present-day universes, raw unadjusted prices, missing fundamentals/news and daily execution assumptions limit the baselines. They must not be presented as full-input live strategies.

## Exploratory findings by researcher

### 1. Day-2-Day

Reported development census: same-session open-to-close gains ≥3%: 19,454; ≥4%: 11,260; ≥5%: 6,765; ≥7%: 2,911; ≥10%: 1,015. Reported denominator: 279,485 eligible bars. Reported gap-chasing expectancy was small relative to the 0.10% round-trip slippage assumption; 38.8% of ≥4% gainers opened down.

The exploratory candidate uses price ≥$5, prior 20-session average volume ≥200,000, prior three-session decline ≤−4%, RSI14 ≤32, opening gap from −6% through −1%, and prior ATR14/price ≥1.5%. Entry at the open, exit at the close unless a stop at open minus 1.5×ATR14 is touched; 0.05% slippage per side.

Previously reported: development 1,221 trades, win rate 53.97%, average net +0.401%, PF 1.307; validation 1,488, win rate 52.08%, average net +0.408%, PF 1.244. These were not recomputed this turn. Source: archived `d2d_cycle1_dev.py`, `d2d_cycle2_dev.py`, `d2d_cycle3_vault.py`.

**Audit issue:** the validation script removes bars with open below $5 before calculating shifted prices, RSI and ATR. This can skip intervening sessions and distort indicators. Daily lows do not validate actual intraday liquidity, spreads, halts or stop execution. Reported “approved” status is withheld pending reproducible, session-complete audit and independent evidence.

### 2. Short-Term Spike

Reported development census for three-session terminal gains ≥5/7.5/10/15%: 30,334 / 15,408 / 8,326 / 2,978; intrawindow peak counts: 55,428 / 28,803 / 16,031 / 5,821. Terminal and peak returns are different objectives.

Reported audit of 5,169 development baseline trades: 2,112 winners and 3,057 losers. Winners drifted on average +0.62% over three sessions and +1.12% over six after exit; 18.0% of checkpoint-exited winners later rose ≥5%. Loser continuation and whipsaw findings motivate better exits, not hindsight reuse.

Exploratory regime study: Stage-2 breakout PF 1.059 on 1,984 windows; oversold capitulation PF 1.690 on 1,738; Stage-4 countertrend PF 1.223 on 7,586. Oversold hypothesis: prior RSI14 <30, prior 20-session decline <−15%, prior relative volume >1.5. Source: `spike_study.py`, `spike_cycle1_dev.py`.

**Audit issue:** these are overlapping fixed-horizon opportunity windows, not the canonical ATR/checkpoint trading engine. The archived script also filters low-price rows before indicators. The earlier summary's V2 validation PF **1.412** has no identified frozen validation replay source among the captured scripts; preserve it as an unsupported prior claim, not a verified metric. Three refinement cycles and final certification are not established.

### 3. BYOB

The development study identified a mathematical lockout in raw history scoring: after two losses, H=0 and the theoretical maximum remaining weighted score is 58.33, below the 60 entry threshold. This can block recovery despite strong later setups.

Candidate history score: **H = 100 × (wins + 2)/(completed trades + 5)**, using only already matured outcomes. The +2/+5 prior is an exploratory assumption, not evidence of a 40% guaranteed win rate. Compare stock-specific versus shared priors and holding checkpoints without choosing winners using future outcomes.

Previously reported development comparison: raw-H 231 trades, PF 1.082; smoothed-H 275, PF 1.158, 41.8% wins; high-beta 2.5×ATR variant PF 1.103. The summary's labeling of **1.103 as validation** is not supported by `run_byob_variants.py`, which runs development variants. The actual validated smoothed-H result is therefore not established here.

Compounder horizons of 20–60 sessions and trend filters for persistently declining stocks are hypotheses, not adopted fixed ticker rules. NVDA/AVGO/ANET and other full-development appreciation figures describe selected historical stocks, not proof of prospective selection. The owner's 2026 stock list creates selection bias when projected backward.

### 4. Long-Term

Hypotheses: baseline initial ATR stops may prematurely exit normal long-horizon corrections; test initial stop multiples 2.0–4.0, especially 3.5, and a signal-close SPY>SMA200 market gate. Wider initial risk is not permission to loosen a protective stop after extension. The owner's three-calendar-month checkpoint remains unchanged.

Captured source: `longterm_diagnostic.py`, `longterm_whipsaw_analysis.py`, `longterm_stretch_analysis.py`, `test_longterm_engine.ts`, `test_longterm_regime_engine.ts`. Some Python retrospective gates use the entry day's closing SPY value, unavailable at that entry open; the TypeScript signal-close gate avoids that specific timing problem.

Previously reported candidate development PF 1.171 and validation PF 1.115 are archived claims. The captured TypeScript regime test ends June 28, 2024; no matching frozen final-validation run was identified. Exact official fundamental weights remain unavailable; this is price-based reduced-data research. Three complete cycles and repeatable out-of-sample qualification are not certified.

### 5. Popular

Hypothesis: attention fade is not necessarily price deterioration. Retain price-based protective exits and remove the separate premature fade exit; avoid exhausted moves.

Captured candidate retains V1 transforms, adds an initial 2.5×ATR stop, rejects five-session price appreciation >8% and dollar-volume surge >7× prior normal, and disables the separate `exitSignal`. It retains the original three-week initial checkpoint and mature-history adaptation. Earlier development experiments used different cutoffs (5%, 6×) and market gates; these are distinct variants, not interchangeable definitions.

Previously reported final candidate PF: development 1.189, validation 1.275. These are not freshly recomputed. Sources: `test_popular_refinement.ts`, `test_popular_combinations.ts`, `test_popular_vault_run.ts`, `test_popular_holding_checkpoints.ts`, `check_v2_curve.ts` and attention diagnostics.

**Audit issues:** the specialized-study forward extrema use a shifted backward rolling window, not a correct forward 20-session window. Full-history replay followed by splitting trades by entry date can label post-boundary outcomes as development results. The saved code establishes hypotheses, not a sealed evaluation protocol or paper qualification.

### 6. Consumer & Entertainment

Reported seasonal study supports investigating pre-holiday anticipation and summer windows, not the claim that “100% of holiday alpha” belongs to any period. Calendar seasonality alone does not demonstrate spending, event attribution or causation.

Exploratory final anticipation candidate: keep V1 reduced-data transforms, initial stop 2.5×ATR, checkpoint 12 trading sessions, signal-close SPY>SMA200 gate, entries in May–July and October–November. This is a proposed replacement for the one-calendar-week checkpoint, not an adopted owner rule.

Previously reported: development PF 1.489, validation PF 1.016, full PF 1.214. Sources: `ce_specialized_study.py`, `test_ce_refinements.ts`, `test_ce_vault_run.ts`, `test_ce_anticipation_run.ts` and checkpoint studies. Numerical values were not rerun here.

**Validation exposure:** the captured vault script evaluates both V2A and V2B, and a separate full-history anticipation script evaluates another candidate. Consequently this period cannot honestly be called untouched single-candidate final validation. PF 1.016 alone is not persuasive repeatable robustness; no live approval follows.

### 7. Sports

Captured candidate uses 3×ATR initial and trailing parameters, activates pullbacks with RSI≤55 and climax RVOL parameter 3.0, then **retrospectively filters generated trades** to pullback setup and non-venue roles. That is not yet an executable pre-entry restricted-universe V2 strategy; changing the engine's eligible setups can alter later learning and signals.

This turn recomputed the following statistics from the already generated temporary candidate trade file, without running a new market replay or optimizing on validation:

| Candidate segment (exit-date split) | Closed trades | Win rate | PF | Sum of net trade returns |
|---|---:|---:|---:|---:|
| Non-venue pullbacks, development | 138 | 37.7% | 1.202 | +168.4% |
| Non-venue pullbacks, validation | 73 | 26.0% | 0.943 | −33.2% |
| Non-venue pullbacks, full | 211 | 33.6% | 1.095 | +135.2% |
| Additional Jan–Mar/June filter, development | 71 | 54.9% | 2.514 | +488.5% |
| Additional Jan–Mar/June filter, validation | 29 | 24.1% | 0.786 | −52.5% |

**Important:** +135.2% is the sum of individual trade percentage returns, not an equal-weight compounded P&L curve. No new V2 portfolio return is established by that table. The recomputation verifies arithmetic on the file, not fills, data coverage or point-in-time integrity of its generating replay.

Reported pullback apparel contribution: 46 trades, 50% wins, PF 2.194; venue cohort PF 0.172. These motivate hypotheses and sample-size checks, not permanent exclusion of every venue. Calendar pre-event comparisons and the “100% event alpha” statement do not establish causation or universal behavior. Event anticipation requires cited availability, own-history, market, peer and non-event controls; the candidate scripts use empty catalyst links.

The script evaluates two candidate subsets against the same validation window, and its exit-date split differs from the entry-date splits elsewhere. **Experimental; prior approval retracted.** Sources: sports candidate experiments, setup comparisons and `test_sports_candidate_dev_and_vault.py`.

## Shared evidence problems to resolve

- The July 2024–December 2026 window has already been exposed. Do not reuse it to tune and then claim fresh validation. Record exposure per candidate; use genuinely later unobserved data for final confirmation, with development-only chronological folds for further research.
- Prior V1 runs already used full history; candidate freeze and exposure records must acknowledge this rather than retroactively call the period untouched.
- Entry-date-only splits can allow long trades to mature in validation while reporting their returns as development. Exit-date-only splits can mix pre-boundary training and evaluation positions. Specify cohort rules, warmup, maturity embargo and crossing-position treatment before replay.
- Recompute indicators on complete authentic session sequences, apply price eligibility at the decision date, and mark gaps rather than silently treating neighboring stored rows as neighboring exchange sessions.
- Do not calculate decisions at today's open from today's closing price, full-day volume or benchmark close.
- Raw unadjusted corporate actions, delisting gaps, ticker transitions and present-day universe bias require evidence-aware handling. Never splice unrelated tickers or synthesize absent prices.
- Fixed-horizon window counts, trade-return sums, PF and compounded portfolio curves answer different questions. State the denominator and aggregation explicitly.
- Development sweeps are not independent refinement cycles. Candidate variants and final tests need a complete audit ledger before qualification.

## What each future V2 run must retain

Append a new immutable run; never overwrite V1. Keep indefinitely:

- Full formula definitions, source version/hash, universe and effective dates, input transforms, unavailable factors, thresholds, entry/exit/stop/checkpoint rules and execution assumptions.
- Dataset fingerprint, calendar/coverage, gap/corporate-action handling, split/embargo dates, candidate freeze, cycle summaries, exposure record and acceptance decision.
- Independently reconciled daily net P&L, gross/cost context, run summary, background SPY comparison and risk metrics. The chart displays one P&L line, no SPY overlay, price overlay or event markers.
- Compact trade history: researcher, ticker, formula/run identity, signal/buy/exit dates, session and calendar holding time, entry/exit prices, gross/net percentage P&L, exit reason, extension and unresolved status. Preserve decimal strings.
- Necessary cited evidence and limitations, plus failed candidate formula versions and concise evaluation summaries.

Only after verified retention and explicit owner-approved inventory/scope can raw intermediate trial logs and agreed market-history categories be removed. Preserve protected P&L, formulas, references and histories. Replace archive-refilling automation with bounded on-demand pulls and required rolling lookbacks **before** market cleanup. No data was deleted in this review.

## Source archive and remaining work

[Evidence index](research-evidence/README.md) holds 44 inert copies of available exploratory scripts and a SHA-256 manifest. It intentionally contains no raw daily-bar archive, credentials or generated trade dump. Temporary paths and original code defects are preserved as evidence; these files are not production modules.

Next execution remains documentation audit → session-complete development-only tests in the requested order → frozen candidate definitions and small rule tests → independent reconciliation → immutable saved V2 records/exports → baseline/candidate graph selection → genuinely fresh qualification. Live trading is separately gated and not authorized. Independent deployment and retention prerequisites are recorded in [Deployment and ownership](ASTR_DEPLOYMENT_OWNERSHIP.md).