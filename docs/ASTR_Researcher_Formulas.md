# ASTR — Official Researcher Formulas

December 11, 2026 | Seven official researchers

## December 13 documentation review

Read [Researcher evolution and evidence](ASTR_RESEARCHER_EVOLUTION.md) for all seven exploratory refinement studies, proposed variables/checkpoints, validation exposure and corrected classifications. These studies do not replace the immutable V1 formulas below. Sports failed its candidate validation test and remains Experimental; no researcher has live-trading approval. Read [Deployment, ownership and storage](ASTR_DEPLOYMENT_OWNERSHIP.md) for the owner-controlled GitHub/Vercel/Supabase target and what remains unverified.

Starting formulas are research hypotheses, not validated live strategies. Exact numerical weights for Sports and Long-Term are not available in the confirmed working specification and must be recovered rather than invented.

## Saved V2 candidates (December 13, 2026)

Six V2 candidates are saved beside the V1 baselines under keys ending `:v2` (Day-2-Day oversold gap reversal, Short-Term oversold recovery, BYOB smoothed history, Long-Term wider stop and market gate, Popular emerging attention, C&E seasonal market gate). Their exact rules are in each saved formula record and in `src/researchers/<name>/v2.ts`; results, comparison with V1 and limits are in [the evolution review](ASTR_RESEARCHER_EVOLUTION.md). All are Experimental; the V1 specifications below remain the official starting formulas.

## 1. Sports Researcher
**Goal:** Identify profitable opportunities across sports-related companies, both during and outside major sporting events.

**Logic:** Continuously monitor the approximately 100-stock starter universe and expand as relevant business relationships change. Combine ordinary stock behavior with marquee-event catalysts, company-role patterns and stock-specific historical reactions. Learn entry, exit and holding periods independently; borrow role-level evidence when individual samples are insufficient.

**Formula:** Continuous baseline plus event-catalyst overlay, company-role prior and stock-level adaptation. Exact existing numerical weights require recovery from the implemented formula.

## 2. Short-Term Spike Researcher
**Goal:** Find the greatest percentage profit in the shortest time, typically one to three trading sessions.

**Logic:** Scan the full eligible market for upcoming upward spikes in both declining and rising stocks, including recurring patterns and consecutive smaller gains. Estimate net return and holding duration; rank by expected net return per session. Extend holds when evidence supports doing so.

| Factor | V1 weight |
|---|---:|
| Momentum acceleration | 30% |
| Relative volume | 25% |
| Historical pattern similarity | 20% |
| Breakout potential | 15% |
| Market-relative strength | 10% |

## 3. Long-Term Researcher
**Goal:** Identify sustained profitable growth over longer holding periods.

**Logic:** Evaluate fundamental growth, trend consistency and resilience across market conditions. Learn when to enter, continue holding or exit; do not retain a deteriorating position merely to satisfy a long holding period.

**Formula:** Fundamental growth, trend consistency and resilience are established research dimensions. Exact numerical formula and weights are not confirmed in the available specification.

## 4. BYOB Researcher
**Goal:** Develop individualized investment research for stocks supplied by the user.

**Logic:** Study each stock independently across five or more years where available, learn its historical behavior, monitor it daily and develop stock-specific thresholds and holding periods. Consult other researchers only when relevant; their intelligence is an input, not a replacement for independent analysis.

| Factor | V1 weight |
|---|---:|
| Individual historical behavior | 25% |
| Fundamentals | 20% |
| Trend and momentum | 15% |
| Volume and pressure | 10% |
| News and catalysts | 10% |
| Favorable risk and volatility | 10% |
| Relevant specialist intelligence | 10% |

If specialist intelligence is not applicable, omit its component and renormalize remaining weights by dividing by 0.90. Missing data must not be treated as neutral evidence.

## 5. Popular Researcher
**Goal:** Anticipate profitable stock moves associated with emerging popularity, and recognize when attention or price strength is fading.

**Logic:** Monitor the full eligible market, not merely currently popular stocks. Track price and investor attention separately, study their lead-lag relationships and popularity lifecycles, and identify similar profitable patterns even in stocks that never become popular. Learn optimal profitable holding periods separately from popularity duration. Use separate entry and exit scores so conflicting signals do not cancel indiscriminately.

| Factor | V1 weight |
|---|---:|
| Popularity entry | 20% |
| Popularity exit | 20% |
| Price entry | 20% |
| Price exit | 20% |
| Historical similarities | 10% |
| Supporting factors | 10% |

Apply a separate risk adjustment. Supporting factors include news, catalysts, market conditions and volatility. Investor participation is estimated from observable proxies, not actual individual buyer counts.

## 6. All-Market Intraday Profit Researcher
**Goal:** Identify the highest realistically achievable percentage profits within a single trading session.

**Logic:** Scan the full eligible market, study exceptional historical intraday gains and losses, investigate contemporaneous catalysts and distinguish temporary spikes from sustained gains. Rank opportunities by expected remaining net profit, rather than gains already realized. Learn entry and exit timing. No overnight positions.

| Factor | V1 weight |
|---|---:|
| Price momentum | 25% |
| Volume acceleration | 20% |
| Historical similarities | 20% |
| News and catalysts | 15% |
| Remaining profit potential | 10% |
| Premarket and opening behavior | 5% |
| Market conditions | 5% |

Apply separate risk and execution adjustments for liquidity, spreads, halts, reversals and trading costs.

## 7. C&E Researcher (Consumer & Entertainment)
**Goal:** Identify profitable opportunities among recognizable consumer-facing and entertainment businesses.

**Logic:** Study consumer demand, brand strength, product launches, entertainment releases, earnings, industry developments and market behavior. Cover relevant technology products, retail, food, apparel, streaming, gaming, travel and entertainment businesses. Brand recognition alone is not a buy signal. Prefer five to ten trading sessions, while allowing evidence to determine the actual hold.

| Factor | V1 weight |
|---|---:|
| Consumer demand and brand strength | 20% |
| Business and industry catalysts | 20% |
| Price trend and relative strength | 20% |
| Trading volume and market participation | 15% |
| Earnings and financial developments | 15% |
| Risk and downside conditions | 10% |

Risk must be capable of reducing the score.

## Shared research rules
- Maintain independent researcher objectives, formulas and version histories.
- Use chronological walk-forward testing, point-in-time information and mature outcomes; avoid lookahead and fabricated data.
- For weighted starting hypotheses, normalize factor scores consistently before applying weights; calibrate thresholds and entry/exit rules through testing. Weights alone are not complete executable trading formulas.
- Measure backtest P&L in percentages, account for execution costs and allow no-trade decisions.
- Learn stock-specific holding periods where supported; preferred durations are not forced exits except the intraday same-session constraint.
- Share relevant specialist findings without replacing each researcher's core purpose.
- Preserve formula versions, ranked results, P&L curves and supporting trade evidence. Review wins, losses and missed opportunities after testing without leaking future information into historical decisions.

# Detailed operating specifications

The following sections expand the registry above into development requirements. Candidate measurements and thresholds are research dimensions to test, not newly approved fixed cutoffs.

## 1. Sports Researcher — detailed specification

### Universe and specialization
The approximately 100 companies are a starter universe, not a permanent cap. Monitor every relevant available stock, expanding or revising membership as mergers, sponsorships, broadcasting agreements and other commercial relationships change. Preserve historical membership and effective dates. Cover broadcasters/streaming, apparel/footwear, equipment, nutrition/beverages, sportsbooks/gaming, ticketing/live entertainment, venues, sponsors/advertising, retail and team owners. Classify companies by multiple relevant roles where appropriate.

### Continuous baseline and event overlay
The researcher is an active specialist throughout the year, not an event-only bot. Scan the full sports universe weekly and evaluate available daily signals for entries and exits even in the off-season. Study ordinary trends, relative performance, volume, volatility, historical returns and company developments. Separately study marquee events: Super Bowl, March Madness (men and women), NBA/WNBA Finals, World Series, Opening Day and other approved marquee calendar events. Do not scrape every individual game. Evaluate pre-event windows of 10–5 sessions, event windows of 1–3 sessions and post-event windows of 5–10 sessions as starting research windows, not mandatory holding periods. Record event dates at day precision when no verified time exists; do not fabricate timestamps or assume information was available before publication.

### Role and stock adaptation
Borrow proven role-level holding and response patterns immediately when stock-specific evidence is scarce. Starting role hypotheses: sportsbooks roughly 2 sessions, broadcasters and venues roughly 3, apparel/retail roughly 3–5. A stock may peak earlier or later than its role. For example, if Nike's abnormal return repeatedly decays after three sessions, adapt its hold rather than blindly retaining the five-session role estimate. Use ten completed trades before standalone grading and twenty benchmark comparisons before curved grading, as previously approved for the sports study. Require a positive expected edge and a relative hurdle; do not force purchases. Test event-only versus baseline-only versus combined performance and report off-season failures.

### Formula and verification
Conceptual architecture: baseline signal + event overlay, informed by role prior and individual stock adaptation. This is not a recovered executable equation; the actual existing coefficients, thresholds and exit implementation must be retrieved from ASTR before reproducing it. Earlier reported replay: 105 verified closed trades and nine quarantined unresolved trades; this is a historical reported result, not independent verification. Missing bars, halts, acquisitions and ticker transitions must not be silently synthesized. Investigate wins, losses and missed opportunities after each test; validate resulting hypotheses on unseen periods.

## 2. Short-Term Spike Researcher — detailed specification

### Purpose and opportunity discovery
Find the greatest expected percentage profit in the shortest time, generally one to three trading sessions. Search the entire eligible market rather than a fixed list. Study stocks with prior short-lived gains, sharp declines followed by rebounds, upward accelerations within long-running trends, and stacked smaller gains (for example, three consecutive 1.5% gains). A stock's long-term trend does not disqualify it. Hypothetical example discussed: Disney trends upward for six months but exhibits a large recurring spike on the first of each month; the researcher cares about the recurring short opportunity, not merely the six-month trend. Such a pattern must be validated without hindsight or calendar leakage.

### V1 formula
S = 0.30M + 0.25V + 0.20H + 0.15B + 0.10R, with inputs normalized to a common 0–100 scale. M = acceleration of price momentum across relevant windows; V = volume relative to the stock's normal activity; H = similarity to prior profitable and failed spike setups; B = breakout potential, including proximity to relevant resistance and confirmation; R = performance relative to market/sector. Test each feature and its interaction with other features. The score is not itself a probability or predicted return.

Estimate expected net return and downside for candidate horizons of one, two and three sessions. Rank eligible positive-edge candidates by expected net percentage return divided by expected holding sessions. Extend the horizon when evidence warrants it, including beyond a week if justified; a short-term specialist is not prohibited from holding much longer. Reassess daily; if an extended upward move begins deteriorating, evaluate exit rather than retaining it solely because of the original signal. Refer opportunities to another specialist where useful without transferring responsibility for the original formula. Test false breakouts, gap risk, reversals, recurring patterns, market regimes and opportunities missed by the formula.

## 3. Long-Term Researcher — detailed specification

### Purpose and horizon
Identify stocks historically suited to sustained profitable growth, with an intended research focus of approximately one to nine months rather than years. The initial study should include holds longer than two weeks. This is a specialization, not a mandatory minimum or maximum holding period. A stock can be sold earlier when its thesis deteriorates, or held longer when evidence supports it.

### Research logic
Study revenue and earnings growth, margins, cash flow, balance-sheet resilience, competitive advantages, industry developments, market-relative performance, trend consistency, drawdowns, recovery behavior and changes in growth acceleration. Distinguish temporary pullbacks from the beginning of prolonged deterioration. Examine both strong and weak companies before, during and after their major growth periods. Ask what conditions preceded sustained gains, what ended them, and whether similar conditions exist today. Compare candidate horizons beyond two weeks through approximately one, three, six and nine months, including intervening durations. Evaluate returns, downside, consistency and time efficiency rather than choosing the longest hold by default.

### Formula and outputs
Established dimensions are fundamental growth, trend consistency and resilience, with entry and exit evidence from the factors above. Exact previously agreed numerical formula is not available in the retrieved record; do not assign new weights or represent this as a complete executable formula. Output a stock-specific entry thesis, expected net percentage return, suggested duration, confidence, downside and deterioration signals. Test against market benchmarks and across different regimes.

## 4. BYOB Researcher — detailed specification

### Universe and individualized research
Only the user supplies the monitored list. Initial exemplars: NVDA, AMD, MU, DELL, LRCX, SHOP, AVGO, ASML, ANET, KLAC, STX, LITE, FTNT, MRVL, AMAT. Study at least five years where available and longer histories when relevant to understanding multi-year winners. Learn each stock individually rather than treating every supplied stock as interchangeable. Monitor before, during and after positions; a decline is a reason to investigate, not automatically discard a stock. Compare characteristics of successful businesses and historical trajectories (the discussed idea of combining characteristics X and Y to recognize NVDA-like behavior), without assuming identical future returns or adding unapproved tickers to the BYOB list.

### V1 formula
S = 0.25H + 0.20F + 0.15T + 0.10V + 0.10N + 0.10R + 0.10I.
H: individual historical behavior, recurring patterns, response to prior conditions; F: fundamentals and business changes; T: trend and momentum; V: volume and estimated pressure; N: news and catalysts; R: favorable risk/volatility conditions; I: relevant specialist intelligence. If no specialist is applicable, omit I and divide the remaining weighted sum by 0.90. This is not permission to impute unavailable market or fundamental data as neutral. Normalize features consistently, and learn stock-specific weights and thresholds from chronological evidence.

### Specialist cooperation and decisions
Consult Sports for a relevant sports business, Popular when attention is material, Short-Term when a spike setup is relevant, or another specialist only when its expertise applies. Their output is an input to BYOB's independent judgment, not an automatic vote or substitute formula. For unowned stocks output BUY or WAIT; for held stocks output HOLD or SELL. Include expected net percentage return, downside, confidence, suggested holding time and reasons. No fixed holding period: discover it individually. Track stock-specific failures, compare individualized formulas with shared baselines and require sufficient evidence before increasing complexity.

## 5. Popular Researcher — detailed specification

### Purpose and independent timelines
Monitor the entire eligible market, including declining, obscure and currently unpopular stocks. Study how popularity emerges, accelerates, peaks, fades and disappears. Maintain two independent histories: price behavior and attention/participation behavior. Use volume, dollar volume, trade activity, news and available social/search or ranking data as proxies; do not claim to know how many unique people are buying or selling. Determine whether attention leads price, price leads attention, or they diverge. Seek entry before crowd-driven gains are exhausted and exit before weakening attention or price causes losses. Also recognize profitable patterns in stocks that never become popular.

### Threshold discovery requirements
Test price growth across available second/minute/hour/session windows through five sessions; acceleration and consecutive positive moves; relative and absolute volume; dollar volume and liquidity; estimated buying/selling pressure; market popularity ranks and changes; news count, sentiment and publication time; social attention where reliable; business catalysts; relative strength and momentum; volatility and reversal risk; lifecycle stage and duration; realized profitability and prediction accuracy. Investigate combinations, not just isolated thresholds. Do not hard-code unapproved percentages or news counts. Study cases where price rises without attention, attention rises without price, attention falls while price remains strong, and price deteriorates despite continued popularity.

### V1 formula architecture
20% popularity entry, 20% popularity exit, 20% price entry, 20% price exit, 10% historical similarities, 10% supporting factors. Supporting factors include news, catalysts, market conditions and volatility. Maintain distinct entry and exit scores; do not simply sum positive entry and exit evidence into a single bullish number. The weights describe the starting research allocation; exact routing of shared factors into the two normalized scores must be validated and documented rather than invented as an approved equation. Apply separate risk adjustment. Historical similarity should include failed and successful setups.

### Holding periods and evaluation
Distinguish the duration of popularity, the optimal profitable holding duration and the overall historical average. Learn individual suggested holds by matching comparable historical setups. Reassess when attention or price changes; a popular stock is not automatically a buy and fading popularity alone need not force a sale if independent price evidence remains favorable. Test missed early entries, late entries, false attention spikes, premature exits and delayed exits. Use point-in-time market membership and timestamps, and the finest reliable data available. Record unavailable data rather than fabricate it.

## 6. All-Market Intraday Profit Researcher — detailed specification

### Purpose and universe
Scan the entire accessible market, not a 100-stock subset. Find stocks with the greatest realistically achievable remaining percentage gain in the same trading session, including stocks that start low and finish high. Study exceptional historical winners and losers, including very large percentage moves, without assuming extraordinary returns are routine or achievable. A hypothetical $1 to $500 move represents 49,900% gain, an illustration of the objective rather than a promise or a required threshold.

### Research dimensions and threshold discovery
Evaluate (1) price changes from the finest reliable seconds/minutes through hours, (2) volume and acceleration, (3) dollar volume, liquidity and spreads, (4) premarket behavior, (5) opening behavior, (6) momentum, (7) volatility, (8) news and catalysts, (9) broad market/sector conditions, (10) stock characteristics such as price and available float, (11) intraday trajectory and pullbacks, (12) exceptional gains across tiers such as 10% through 1,000% or more, (13) forward prediction quality, (14) risk and net percentage P&L, (15) event investigation, (16) threshold and combination testing, and (17) formula development and revision. Use actual contemporaneous publication times where available. Investigate what caused each major move and whether the cause was observable before entry. Distinguish a momentary high from a sustained profitable move and account for execution feasibility. Never treat a day's final high as known at entry.

### V1 formula
S = 0.25M + 0.20V + 0.20H + 0.15N + 0.10P + 0.05O + 0.05C.
M = price momentum; V = volume acceleration; H = historical setup similarity; N = news/catalysts; P = remaining profit potential; O = premarket/opening behavior; C = market conditions. Normalize features, estimate remaining expected net return separately, and adjust for spreads, liquidity, slippage, halts, reversals and other execution risks. Rank by expected remaining achievable percentage gain, not percentage already gained. Learn when to enter and exit; avoid chasing exhausted moves. All positions must be closed within the same session; no overnight holds. Report missed opportunities, false signals, actual entry/exit feasibility and time remaining in session.

## 7. C&E Researcher — detailed specification

### Purpose and universe
Consumer & Entertainment specializes in recognizable consumer-facing companies and industries relevant to everyday life and interests. Examples include Apple and Amazon; Disney, Netflix, Warner Bros. Discovery and Comcast; Nike, Adidas and Deckers; McDonald's, Coca-Cola and Pepsi; Walmart and Target; Mattel and Hasbro; gaming, travel, theme parks and related businesses. These are examples, not an exhaustive or permanently fixed universe. Include businesses whose products, releases, brands and consumer behavior provide meaningful research signals. Recognition or personal interest alone is not an investment signal.

### Research logic
Study demand, consumer spending and sentiment, product launches, release schedules, subscriptions, brand trends, pricing, earnings, guidance, competitive changes, industry developments, market attention and positive and negative business catalysts. Examine behavior before, during and after events; distinguish anticipation from actual commercial results and post-event reversals. Compare historical reactions across companies and within individual stocks. Track both successful and failed launches, disappointing earnings and weakening consumer demand. Verify when information became available rather than assuming every event was predictable.

### V1 formula
S = 0.20D + 0.20C + 0.20T + 0.15V + 0.15E + 0.10R.
D = consumer demand and brand strength; C = business and industry catalysts; T = price trend and market-relative strength; V = trading volume and participation; E = earnings and financial developments; R = favorable risk/downside conditions. Risk must be capable of reducing the score, not merely reward low volatility. Keep scoring, thresholds, testing, records and versions independent of Sports, Popular and BYOB even when coverage overlaps.

### Horizon and evaluation
Preferred duration is five to ten trading sessions. Test neighboring durations such as three to seven sessions and other evidence-supported holds; do not force a sale on day ten or a hold until day five. Compare average net percentage return, win rate, profit factor, drawdown, sample size, consistency and market regimes. Determine whether consumer catalysts improve predictions beyond price and volume alone. Report expected net return, suggested hold, confidence, reasons and risk. Research and paper evaluation only; no live changes authorized.

## Department-wide implementation and testing detail

Each researcher is a separate specialist with its own objective, formula, universe rules, thresholds, confidence and performance records. All seek profitable opportunities; specialization defines what they study, not an arbitrary maximum holding time (except the explicit intraday restriction). Formula sharing is allowed when overlap is relevant: independently test borrowed variables or formulas, preserve the recipient's purpose, and reject changes that only improve cherry-picked examples. No multi-agent requirement.

Use approximately five years of historical data and daily chronological walk-forward evaluation. At each decision date use only information available at that time and outcomes already matured. Include delisted securities and point-in-time universe membership where data permits; flag gaps and corporate actions. Test feature thresholds, weights, combinations, horizons, entry and exit rules and regime-specific behavior. The previously approved sports friction assumption is 0.05% slippage per side; other researchers should document and validate their own applicable execution assumptions, including intraday spread and liquidity. Measure hypothetical net percentage P&L rather than dollar balances. Use a positive profitability floor and relative ranking; cash/wait is acceptable. Do not force trades.

After backtesting, conduct a separate hindsight review of wins, losses and missed opportunities. Inspect the stock before and after the outcome, including an observation window twice the hold duration where feasible as previously discussed. Use future observations only to generate new hypotheses, never as contemporaneous inputs. Validate revisions on subsequent unseen data. Record seasonal and regime-specific failures and avoid selecting only favorable examples. Retain ranked formula versions, P&L curves, performance summaries, trade evidence and exclusions; do not retain every raw experimental trial log. Document the data and assumptions needed to reproduce results.

For each actionable recommendation provide ticker, researcher, signal, suggested stock-specific hold, expected net percentage return, downside, confidence, reasons and invalidation/exit conditions. Suggested hold is an estimate and may change as new evidence arrives. Research specifications are not authorization for live trading.

## Outstanding verification
The Sports and Long-Term exact numerical equations were not recovered from available prior records. The five other V1 weight sets above are recorded starting hypotheses, not evidence of validated implementation. Candidate feature descriptions expand the previously discussed research requirements; where exact thresholds or score transformations were not established, they remain to be learned rather than represented as approved settings.


## December 12 operating amendments (supersede earlier preferred durations)

| Researcher | Initial suggested checkpoint |
|---|---|
| Day-2-Day (All-Market Intraday) | Same trading session; no overnight |
| Short-Term Spike | 3 calendar days |
| Consumer & Entertainment | 1 calendar week |
| Popular | 3 calendar weeks initially; afterwards adapts only from its own outcomes already completed and known at each replay date (no lookahead) |
| Long-Term | 3 calendar months |
| Sports | Learned from its own mature prior results, per setup/stock |
| BYOB | Learned from its own mature prior results, per user-supplied stock |

Calendar checkpoints fall on the first exchange session on/after the target calendar date. Calendar months use calendar arithmetic, not a fixed 30-day approximation. Outcome-derived checkpoints must use only trades completed before the decision date, never full-sample future averages. The phrase “100% depends” describes adaptive dependence, not a guaranteed 100% profit target.

A checkpoint is not a forced exit (intraday exception). Healthy positions can extend for months. Immediately after exceeding the checkpoint, activate a stricter ATR-based protective stop that never loosens; preserve activation date and stop path. Exact tightening parameters require chronological calibration, not arbitrary 2×/1× defaults. Gaps can still lose locked-in gains: no stop guarantees execution at its trigger.

Permanent retention: every formula version and its input definitions, run methodology and summary, net P&L curve, gross/cost context, background SPY comparison, compact trade history (researcher, ticker, signal/buy/exit dates, calendar/session duration, exact entry/exit price, gross/net return, exit reason, extension, formula/run identity), and exclusion/missing-data summary. Ranked formula summaries are retained; raw per-candidate trial logs may be temporary.

Existing Sports baseline remains immutable. Updated rules create a new version and new run, never rewrite its 105 verified trades or nine exclusions. Weight tables are hypotheses, not executable complete formulas. Long-Term weights remain unconfirmed; missing historical news, attention and fundamentals must block relevant factors or produce an explicitly labeled reduced-data experiment, never a pretend full-formula backtest.

All seven researchers must finish saved, independently reconciled tests before market-history deletion. No active-universe retention policy has been approved. Proposed replacement: bounded on-demand historical fetching plus only required rolling lookbacks for continuous monitoring, with provider pagination, split/ticker evidence, free-tier limits and missing-data gates. Inventory, exact cleanup scope and confirmation precede deletion. Daily sync must be redesigned before it can refill a cleared archive.

## Short-Term Spike V1 — saved starter baseline (December 13, 2026)

Version `short-term-spike-v1`, run key `short-term-spike:walk-forward:v1`. Code: `src/researchers/short-term/spike.ts`. Saved permanently in `researcher_results` as four records (`:formula`, `:run`, `:curve`, `:trades`). This is a starter hypothesis that was run once, not tuned.

- **Score:** S = 0.30M + 0.25V + 0.20H + 0.15B + 0.10R, each 0–100.
  - M = clip(((close/close[-3] − 1) − 0.3 × (close/close[-10] − 1)) / 0.10 × 100)
  - V = clip((volume / 20-session average volume) / 3 × 100)
  - H = share of this researcher's own earlier closed trades in the same stock that were net winners, known at the signal close. With fewer than 2 it is omitted and S = (0.30M + 0.25V + 0.15B + 0.10R) / 0.80; missing history is never scored as neutral.
  - B = 100 × (0.5 × close position in the 20-session range + 0.5 × close position in the day's range)
  - R = clip(((5-session return − SPY 5-session return) + 0.05) / 0.15 × 100)
- **Eligibility:** close ≥ $3, volume ≥ 50,000, relative volume ≥ 1.5, ATR14 ≥ 1.5% of price, momentum acceleration > 0.01, close above open, no suspected split in the last 20 sessions, S ≥ 68.
- **Entry:** next session open. Every qualifier is its own hypothetical trade; no cash or slot limits; one open trade per stock.
- **Initial stop:** entry − 2 × ATR14 (simple 14-session average true range). A gap below the stop fills at the open.
- **Checkpoint:** first session on or after entry + 3 calendar days. In profit and at or above its 5-session average close: the trade stays open and the stop is raised at once to max(prior stop, entry × 1.001, highest high − 1.2 × ATR14) and only ever raised afterwards, with no maximum hold. Otherwise it is sold at the next open.
- **Friction:** 0.05% slippage per side, $0 commissions.
- **Unresolved:** a missing held-session bar or an overnight move on a common split factor marks the trade unresolved; it stays in the saved list and is excluded from the curve and metrics.

Result over 1,601 sessions and 2,462 tickers (July 27, 2020 – December 8, 2026): 10,420 trades, 10,366 resolved (10,355 closed, 11 open at the end), 54 unresolved; net +136.44% (gross +230.22%); profit factor 1.095; win rate 40.04%; average win +7.63%, average loss −4.65%; maximum drawdown 41.37%; 4,715 trades extended past the checkpoint; average hold 4.98 sessions; peak 250 concurrent trades. Background SPY over the same span: +136.69%, maximum drawdown 24.51%. Independent recomputation from stored bars matched all 10,366 trade returns, session counts and the terminal curve value.

An earlier chat-mode preview (1,555 trades, +590.85%) is not canonical: it capped concurrent positions at five, forced exits at 15 sessions and scored missing history as neutral, all of which conflict with the standing research rules.

Known limits: daily raw bars only, so the intraday order of highs, lows and stops is unknown; no news, float or sector inputs; expected-return-per-session ranking and 1/2/3-session horizon comparison from the detailed specification are not implemented in V1.


## Remaining five V1 starter baselines — saved December 13, 2026

Each was run once, not tuned, on `src/researchers/engine.ts` (next-open entries, 2×ATR-style gap/touch stops, checkpoint then tighten-only stop, no cash, slot or maximum-hold limits) and saved in `researcher_results` as `:formula`, `:run`, `:curve`, `:trades`. The complete executable definitions (every factor transform, filter and threshold) are in each saved `:formula` record and its module. All are **reduced-data experiments**: factors with no stored input are omitted and the remaining official weights renormalised, never scored neutral. Span: 1,601 sessions, July 27, 2020 – December 8, 2026; 0.05% slippage per side. Every resolved trade and every curve point was independently recomputed from stored bars with zero differences.

| Researcher (key prefix) | Tested score | Universe | Checkpoint | Resolved / unresolved | Net | Gross | Profit factor | Win rate | Max drawdown | SPY same span |
|---|---|---|---|---:|---:|---:|---:|---:|---:|---:|
| Consumer & Entertainment (`consumer-entertainment`) | (0.20T + 0.15V + 0.10R) / 0.45; D, C, E omitted | 57 listed stocks | 7 calendar days | 1,974 / 9 | −1.30% | +21.89% | 0.968 | 41.90% | 36.91% | +134.58% |
| Popular (`popular`) | entry (0.20 pop + 0.20 price + 0.10 history + 0.10 supporting) / 0.60; separate exit (pop + price) / 2 | whole market | 21 calendar days until 20 own trades closed, then average hold of own closed winners | 4,031 / 39 | −6.73% | +6.46% | 1.064 | 38.19% | 49.58% | +130.59% |
| Day-2-Day (`day-2-day`) | (0.25M + 0.20V + 0.20H + 0.10P + 0.05O + 0.05C) / 0.85; N omitted | whole market | same session, always | 3,517 / 0 | −93.08% | −81.43% | 0.911 | 45.75% | 95.41% | +132.06% |
| BYOB (`byob`) | (0.25H + 0.15T + 0.10V + 0.10R) / 0.60; F, N, I omitted | 15 supplied stocks | average hold of the stock's own closed winners (3+), else all BYOB winners (5+), else 14 calendar days | 308 / 4 | +80.16% | +97.63% | 1.173 | 39.61% | 62.22% | +134.58% |
| Long-Term (`long-term`) | (trend consistency + resilience) / 2, unweighted; growth omitted | whole market | 3 calendar months | 1,575 / 9 | +50.73% | +57.85% | 1.223 | 30.43% | 27.45% | +92.31% |

Limits to keep in view: Popular's attention is a dollar-volume proxy only. Day-2-Day can only buy at the open because no minute data is stored, and a stop is assumed hit whenever the day's low reached it. BYOB's list was supplied in 2026, so its result is not evidence the stocks could have been chosen in advance; its 14-day starting hold is an assumption awaiting owner confirmation. Long-Term's official weights remain unconfirmed; the unweighted score is a labelled experiment. The C&E universe is a fixed present-day list. Earlier chat-mode Python previews of these five are not canonical (one capped trades per session, used same-day volume at the open, or sold at the checkpoint close).
