# Shared researcher data-resolution policy

Owner direction, December 27, 2026, for testing to start December 28, 2026.

Applies to **all seven active departments**: Day-2-Day (All-Market Intraday Profit), Sports, Popular, BYOB, Short-Term Spike, Long-Term, and Consumer & Entertainment. The 15-minute upgrade starts with All-Market Intraday Profit.

**Which part of this file wins:** this policy and "Resolved decisions" first, then the numbered addendum sections 1–4 (what the code runs), then the older snapshots, which are kept as history. Where a snapshot says the exact Sports or Long-Term formula is missing, addendum sections 2 and 3 list the rules that run today; Long-Term's official weights are still unconfirmed.

## Research inputs
- Start all seven departments on the verified raw daily archive and the available 15-minute data, wherever relevant.
- Use the finest authentic data first: 15-minute, then hourly, then daily. Preserve the actual resolution and coverage of each observation; never fabricate finer bars from daily prices.
- ASTR stores no separate hourly history; hourly bars are built from saved 15-minute bars. Where 15-minute bars are missing, the working fallback is therefore daily, unless hourly bars are collected separately.
- Daily open/close and other daily OHLCV observations establish longer historical behavior. Hourly and 15-minute observations provide more specific evidence of within-session behavior and entry/exit timing.
- Give finer-resolution evidence greater influence when it supports a more precise inference, especially for intraday entry and exit timing. Weight evidence according to each researcher's objective and horizon; daily history remains valuable for longer-term behavior.
- Actual historical 15-minute coverage must be measured, not assumed to be 90 days or one year. Chart display aggregation is not a research-input retention limit.

## Price sources: SIP is the record, IEX is live
Owner decision, December 28, 2026. SIP combines trades from all U.S. exchanges; IEX is one exchange. SIP is the authoritative history. IEX is provisional: it is what ASTR can see immediately at $0.

| When (Eastern) | Source | What happens |
| --- | --- | --- |
| Every 15 minutes, market hours | IEX | The interval that just closed is collected and screened at once |
| Same run | SIP | The interval before it is saved for the whole market; the free plan serves SIP once it is 15 minutes old |
| 4:30 PM, weekdays | SIP | The full session is pulled again, every interval checked, and the raw daily files are extended |
| Saturday | SIP | Hindsight audit, then the week's qualified stocks move to Google Drive |

| Data | Source | Where it is kept |
| --- | --- | --- |
| Raw daily history, primary | SIP | Google Drive, from January 2, 2020, extended after each close |
| Raw daily history, cross-check | IEX | Google Drive, from July 27, 2020, extended after each close |
| 15-minute history | IEX | Google Drive, July 27, 2020 – September 24, 2026; every stock with an IEX daily bar that month |
| 15-minute, ongoing | IEX | Database, qualification-led list, 30 days, then Google Drive |
| 15-minute, latest five sessions, whole market | SIP | Private file storage in ASTR's backend, not the database |
| 15-minute, older weeks | SIP | Google Drive, stocks that qualified live or in hindsight |
| Splits, dividends, mergers, name changes | Corporate-action records | Google Drive, extended after each close; never written into prices |
| Original archive | Mixed adjusted and unadjusted | 2,692 stocks; preserved, not used for new training |

- **Never combine the two.** No calculation mixes SIP and IEX, and their volumes are never added. Each file states its source.
- **Live decisions stay as made.** The time and reasons each stock qualified on IEX are never rewritten by SIP; Saturday's audit compares them.
- Measured December 28, 2026: a full-market SIP session is about 3 MB compressed, so a week is about 15 MB. In the database the same week would add roughly 160 MB to the 222 MB already there and pass the 350 MB warning, which is why it is kept as files.
- All prices are unadjusted. A trade held across a split is set aside, never counted as a gain or loss. Sports, which uses no absolute price level, runs on split-adjusted copies.
- Hourly bars are built from saved 15-minute bars. Where those are missing, the fallback is daily.
- A stock missing from 15-minute data after September 24, 2026 may simply not have been collected. Record it as not collected, not as no trading.

## Saturday hindsight audit
- Replays the week's screening on verified SIP prices at the same 15-minute steps, then reports picks confirmed, picks that should not have been made, stocks missed, and stocks missed because the live screen was not looking at them.
- Shows what followed each kind of pick, and what looser or stricter scores would have done.
- It improves future screening only. No threshold changes by itself: a change is a new, reviewed rules version, and one week is a small sample.

## How each department uses the data
Starting plan, to be tested; not approved weights.

| Department | 15-minute bars | Daily bars |
| --- | --- | --- |
| Day-2-Day (All-Market Intraday Profit) | Main input: entry after the open, exit timing, the true order of highs, lows and stops | Prior-day context: trend, average volume, volatility |
| Short-Term Spike | Entry timing, fast moves, stop order | Setup and multi-day momentum |
| Popular | Timing of volume surges and fades | Attention and price lifecycle |
| BYOB | Entry and exit timing for each supplied stock | Each stock's long behavior |
| Sports | Reaction around events, where the event time is known | Setups, holding times, off-season behavior |
| Consumer & Entertainment | Reaction to releases and earnings, where the time is known | 5–10 session trends |
| Long-Term | Exit and stop order only | Main input |

## Live updates and independent backfills
- **After every pull:** each successful new market-data pull triggers every applicable researcher to process the new data and update its research.
- A mid-session update uses completed bars only and never counts the unfinished day as a finished daily bar. Rules that need the final close wait for the after-close review.
- A pull that failed or saved nothing new triggers nothing. An update that is still running is not started twice; the next one picks up all new data.
- **Backfills are separate:** historical backfills run on their own. Research does not wait for them, and they never interrupt or delay the live 15-minute schedule.
- Updates are paper-only and never delay or block collection. Measure their running time and storage against the free limits before running them all day.

## Implementation and validation
- Keep resolution weights configurable and separate from the existing researcher factor weights. No fixed numerical resolution weights are approved yet; calibrate through chronological walk-forward testing on comparable observations.
- Avoid double-counting overlapping bars or treating aggregated versions of the same prices as independent evidence.
- Record missing inputs, source, resolution, coverage and confidence; do not silently assign neutral values or claim precise intraday execution from coarse bars.
- Record an explicit forecast before each entry (direction, expected move, number of sessions), so predictive accuracy is measured separately from win rate and profitability.
- Use only information available at each decision time, including completed bars and matured historical outcomes. Do not use a session's eventual high or close to predict an earlier entry.
- July 2020 – December 2026 daily history for the original 2,692 stocks has already been examined by earlier tests. Results on it are development evidence; only trades entered after a version is frozen count as unseen.
- Reuse stored market data and verified archives rather than duplicate provider requests. Do not disrupt collection or recovery.
- Keep existing formulas and results immutable; introduce versioned implementations and validate separately. Paper research only.

## Status on December 28, 2026
| Item | State |
| --- | --- |
| Raw daily archives, corporate actions, 15-minute history | Saved and verified |
| Raw daily files extended after each close | Built; first automatic run December 28, 4:30 PM |
| Delayed SIP beside each IEX pull; 4:30 PM reconciliation | Built; first automatic run December 28 |
| All seven departments on raw SIP daily prices, every listed stock | Built and run once through December 24, 2026; then after each close. Results in `data/research/raw/` |
| Researcher update after each 15-minute pull | Built, watching only: records moves worth investigating and stops reached |
| Saturday hindsight audit | Built; first automatic run January 2, 2027 |
| Daily review on the original mixed archive | Still running beside the raw track; the two are never blended |
| Formulas deciding entries and exits from 15-minute bars | Not built; needs new versions, starting with All-Market Intraday Profit |
| Forecast before each entry | Not built |
| Sports profit check scaled to holding time | Applied when grading the raw track; the formula's own check is still a flat +0.25% |

### First run on raw SIP prices (through December 24, 2026)
15,329 stocks, 1,755 sessions, all 13 saved versions unchanged. Full figures: `data/research/raw/latest.json`.
- Only BYOB V1 (481 trades, +1.92% average) and BYOB V2 (480 trades, +1.75%) pass the profit check on all stocks. Their 15 stocks were chosen by the owner, so this is development evidence, not proof.
- No whole-market version passes on the stocks it was never shaped on. Popular V1 and V2 pass on the 2,692 studied stocks (+0.72% and +1.10%) but lose on new ones (-1.03% and -0.74%). Short-Term Spike V2, which passed on the original file, loses on both (-0.71% and -1.05%).
- Closest on new stocks: Long-Term V2 (+0.40%) and Day-2-Day V2 (+0.05%), both below what is required after costs and holding time.
- All 13 stay Experimental. These results are what the next versions should learn from; they retire nothing.

Build order: 15-minute entries and exits for All-Market Intraday Profit as a new version; forecasts and the Sports check as new versions.

# Existing researcher logic — consolidated review reference

The following are preserved snapshots of existing repository sources, not newly approved rules. Older instructions and experimental versions are retained for review. All seven departments are active, and the 15-minute upgrade starts with All-Market Intraday Profit. Where a snapshot conflicts with the policy above or "Resolved decisions" below, the newer text wins; ask the owner about anything neither covers.

## Official formulas and detailed operating specifications
Source: `docs/ASTR_Researcher_Formulas.md`, blob 4e47e0e18e34d3b209bfefe00dc7269aa15071c3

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


## Existing executable registry
Source: `src/researchers/registry.ts`, blob 5e06dde716997e56ede50e4d73edf3e3229c8c33

```ts
import type { Market } from "./market";
import type { CurvePoint, ResearchTrade } from "./curve";
import type { Snapshot } from "../sports-research/storage";
import { runSwingReplay } from "./engine";
import type { Observe } from "./universal/audits";
import { SPIKE_V1, runSpikeReplay } from "./short-term/spike";
import { CE_FORMULA, CE_V1 } from "./consumer-entertainment/ce";
import { BYOB_FORMULA, BYOB_V1 } from "./byob/byob";
import { LONG_TERM_FORMULA, LONG_TERM_V1 } from "./long-term/long-term";
import { POPULAR_FORMULA, POPULAR_V1 } from "./popular/popular";
import { DAY2DAY_FORMULA, DAY2DAY_V1, runDay2DayReplay } from "./day-2-day/day2day";
import { DAY2DAY_V2, DAY2DAY_V2_FORMULA, runDay2DayReversalReplay } from "./day-2-day/v2";
import { SPIKE_V2, SPIKE_V2_FORMULA } from "./short-term/v2";
import { BYOB_V2, BYOB_V2_FORMULA } from "./byob/v2";
import { LONG_TERM_V2, LONG_TERM_V2_FORMULA } from "./long-term/v2";
import { POPULAR_V2, POPULAR_V2_FORMULA } from "./popular/v2";
import { CE_V2, CE_V2_FORMULA } from "./consumer-entertainment/v2";

export interface ReplayResult { trades: ResearchTrade[]; attrition: Record<string, number>; points: CurvePoint[]; metrics: Snapshot; universeMissing?: string[] }
export interface ResearcherDef {
  name: string; key: string; version: string; marketTicker: string;
  formula: Snapshot; pointInTime: string;
  /** Set on a later version: the registry id of the saved baseline it is compared with. */
  candidateOf?: string;
  /** Stocks this researcher looks at; null = whole stored market. */
  universe: readonly string[] | null;
  /** `observe` only listens to each decision (for the daily audits); results are identical with or without it. */
  run(market: Market, observe?: Observe): ReplayResult;
}

const cfg = SPIKE_V1;
const sameSessionPointInTime = "decisions at the open of session t use closes and indicators through t-1 plus the opening prices of t";
const swingPointInTime = "signals at close t use sessions <= t; entries at open t+1; own-history inputs and learned checkpoints use only this researcher's trades already closed by close t";

/** Every researcher after Sports. Keys are permanent: a changed rule is a new version and a new key. */
export const RESEARCHERS: Record<string, ResearcherDef> = {
  "short-term-spike": {
    name: "Short-Term Spike Researcher", key: cfg.key, version: cfg.version, marketTicker: cfg.marketTicker,
    pointInTime: "signals at close t use sessions <= t; entries at open t+1; H uses only this researcher's trades already closed by close t",
    universe: null, run: (market, observe) => runSpikeReplay(market, cfg, observe),
    formula: {
      researcher: "Short-Term Spike Researcher", methodology_version: cfg.version, lifecycle: "starter_baseline_hypothesis",
      formula: "S = 0.30M + 0.25V + 0.20H + 0.15B + 0.10R, each factor on 0-100",
      weights: { ...cfg.weights },
      factors: {
        M: "clip(((close/close[-3]-1) - 0.3*(close/close[-10]-1)) / 0.10 * 100)",
        V: "clip((volume / 20-session average volume including today) / 3 * 100)",
        H: "percentage of this researcher's own earlier closed trades in the same stock that were net winners, known at the signal close; with fewer than the minimum it is omitted and S = (0.30M+0.25V+0.15B+0.10R)/0.80",
        B: "100 * (0.5 * position of close in the 20-session high-low range + 0.5 * position of close in the day's range)",
        R: "clip(((5-session return - SPY 5-session return) + 0.05) / 0.15 * 100)",
      },
      filters: { min_price: cfg.minPrice, min_volume: cfg.minVolume, min_relative_volume: cfg.minRelativeVolume, min_atr_pct: cfg.minAtrPct, min_momentum_acceleration: cfg.minMomentumAcceleration, close_above_open: true, no_suspected_split_within_sessions: cfg.splitLookbackSessions },
      score_threshold: cfg.scoreThreshold, min_prior_outcomes_for_H: cfg.minPriorOutcomes,
      entry: "next session open after the signal close; every qualifier is an independent hypothetical trade; no cash or slot limits; one open trade per stock",
      initial_stop: `entry - ${cfg.initialStopAtr} x 14-session average true range at the signal close; gap opens fill at the open`,
      checkpoint: `first session on or after entry date + ${cfg.checkpointCalendarDays} calendar days; not a forced exit`,
      extension: `in profit and close at or above its 5-session average: hold on, stop immediately raised to max(prior stop, entry x ${cfg.breakevenLock}, highest high - ${cfg.extensionStopAtr} x ATR14) and only ever raised afterwards; otherwise exit at the next session open`,
      friction: `${cfg.slippagePerSide} slippage per side; $0 commissions`,
      atr: "simple 14-session average of true range", warmup_sessions: cfg.warmupSessions,
      data_limits: "daily raw unadjusted bars only; intraday order of stop and high is unknown, stops are assumed to trigger when the session low reaches them; no news, float or sector inputs in V1",
      broker_orders: false,
    },
  },
  "consumer-entertainment": { name: "Consumer & Entertainment Researcher", key: CE_V1.key, version: CE_V1.version, marketTicker: CE_V1.marketTicker, formula: CE_FORMULA, pointInTime: swingPointInTime, universe: CE_V1.universe, run: (m, observe) => runSwingReplay(m, CE_V1, observe) },
  "byob": { name: "BYOB Researcher", key: BYOB_V1.key, version: BYOB_V1.version, marketTicker: BYOB_V1.marketTicker, formula: BYOB_FORMULA, pointInTime: swingPointInTime, universe: BYOB_V1.universe, run: (m, observe) => runSwingReplay(m, BYOB_V1, observe) },
  "long-term": { name: "Long-Term Researcher", key: LONG_TERM_V1.key, version: LONG_TERM_V1.version, marketTicker: LONG_TERM_V1.marketTicker, formula: LONG_TERM_FORMULA, pointInTime: swingPointInTime, universe: LONG_TERM_V1.universe, run: (m, observe) => runSwingReplay(m, LONG_TERM_V1, observe) },
  "popular": { name: "Popular Researcher", key: POPULAR_V1.key, version: POPULAR_V1.version, marketTicker: POPULAR_V1.marketTicker, formula: POPULAR_FORMULA, pointInTime: swingPointInTime, universe: POPULAR_V1.universe, run: (m, observe) => runSwingReplay(m, POPULAR_V1, observe) },
  "day-2-day": { name: "Day-2-Day Researcher", key: DAY2DAY_V1.key, version: DAY2DAY_V1.version, marketTicker: DAY2DAY_V1.marketTicker, formula: DAY2DAY_FORMULA, universe: null, run: (m, observe) => runDay2DayReplay(m, DAY2DAY_V1, observe),
    pointInTime: "decisions at the open of session t use closes and indicators through t-1 plus the opening prices of t; own-history inputs use only trades finished by close t-1" },
  // Version 2 candidates: new keys beside the saved baselines, never replacements for them.
  "day-2-day-v2": { name: "Day-2-Day Researcher", key: DAY2DAY_V2.key, version: DAY2DAY_V2.version, marketTicker: DAY2DAY_V2.marketTicker, formula: DAY2DAY_V2_FORMULA, pointInTime: sameSessionPointInTime, candidateOf: "day-2-day", universe: null, run: (m, observe) => runDay2DayReversalReplay(m, DAY2DAY_V2, observe) },
  "short-term-spike-v2": { name: "Short-Term Spike Researcher", key: SPIKE_V2.key, version: SPIKE_V2.version, marketTicker: SPIKE_V2.marketTicker, formula: SPIKE_V2_FORMULA, pointInTime: swingPointInTime, candidateOf: "short-term-spike", universe: SPIKE_V2.universe, run: (m, observe) => runSwingReplay(m, SPIKE_V2, observe) },
  "byob-v2": { name: "BYOB Researcher", key: BYOB_V2.key, version: BYOB_V2.version, marketTicker: BYOB_V2.marketTicker, formula: BYOB_V2_FORMULA, pointInTime: swingPointInTime, candidateOf: "byob", universe: BYOB_V2.universe, run: (m, observe) => runSwingReplay(m, BYOB_V2, observe) },
  "long-term-v2": { name: "Long-Term Researcher", key: LONG_TERM_V2.key, version: LONG_TERM_V2.version, marketTicker: LONG_TERM_V2.marketTicker, formula: LONG_TERM_V2_FORMULA, pointInTime: swingPointInTime, candidateOf: "long-term", universe: LONG_TERM_V2.universe, run: (m, observe) => runSwingReplay(m, LONG_TERM_V2, observe) },
  "popular-v2": { name: "Popular Researcher", key: POPULAR_V2.key, version: POPULAR_V2.version, marketTicker: POPULAR_V2.marketTicker, formula: POPULAR_V2_FORMULA, pointInTime: swingPointInTime, candidateOf: "popular", universe: POPULAR_V2.universe, run: (m, observe) => runSwingReplay(m, POPULAR_V2, observe) },
  "consumer-entertainment-v2": { name: "Consumer & Entertainment Researcher", key: CE_V2.key, version: CE_V2.version, marketTicker: CE_V2.marketTicker, formula: CE_V2_FORMULA, pointInTime: swingPointInTime, candidateOf: "consumer-entertainment", universe: CE_V2.universe, run: (m, observe) => runSwingReplay(m, CE_V2, observe) },
};

```

## Researcher evolution and experimental results
Source: `docs/ASTR_RESEARCHER_EVOLUTION.md`, blob 4ef7eba53aa287211608acb4323a8913d0d03f4d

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
## Update, later on December 13, 2026: the 14-test battery, its retraction, the audit and the saved V2 candidates

### The 14 tests are part of every researcher's refinement

The owner's battery is adopted alongside the protocol above, per researcher: (1) individual variables, (2) variable combinations, (3) thresholds, (4) formula-variable weights, (5) winning-trade review, (6) losing-trade review, (7) missed opportunities, (8) premature sales, (9) late sales, (10) holding periods and checkpoints, (11) bullish, bearish and sideways markets, (12) sensitivity to small changes, (13) chronological retesting, (14) final full replay that becomes the saved history and P&L curve.

Tests must run on the stateful researcher engines (one open trade per stock, next-open entries, real stops and checkpoints). Formula-variable weights, position weighting and entry/exit filters are three different things and are reported separately. Sideways markets are a required third condition.

### Retracted: the first all-at-once 14-test report

The first report claimed six researchers "passed all 14 tests" and were "approved". It is withdrawn in full. Its scripts scanned every bar independently instead of running the engines, so a stock in a long uptrend produced a new "trade" every day (BYOB 4,915 and Long-Term 24,665 instead of 308 and 1,575 executed trades); compounding those overlapping windows produced meaningless returns; "weight optimisation" tested on/off filters, not weights; several validation figures were carried over from earlier unsupported claims; and the scripts were not kept. None of its numbers may be cited.

### Audit of the eight review concerns

Scripts: `audit_14_concerns.ts`, `run_full_investigation.ts`, `reconcile_all_metrics.ts`, `audit_sports.ts`, `audit_sports_fast.ts` in the [evidence archive](research-evidence/README.md). They replay the saved V1 rule sets on the real engines. They were run in chat and not re-run for this document, except where a figure matches a saved record.

| Concern | Status |
|---|---|
| 1. Trade counts | **Confirmed.** The engines refuse a second purchase of a held stock (`qualified_already_holding`); the large counts were overlapping windows, not trades. Executed counts match the saved V1 records. |
| 2. Weights | **Only Short-Term Spike was tested** (five weight sets, full history). The weight table shown in chat for the other six researchers did not match their saved formulas and is withdrawn. Weight testing for those six is still open. |
| 3. Checkpoints | Reported for Spike 3 vs 5 days, Long-Term 3 vs 6 months, Popular 3 vs 4 weeks. The Popular rows fixed the checkpoint and so are not the saved adaptive V1, and one "average hold" cell was a copying error. The owner's starting checkpoints stand because they are the owner's rule, not because these full-history comparisons proved them best. |
| 4. Market conditions | Reported for all seven V1 runs with SPY within ±2% of its 200-session average as sideways. Trades are grouped by entry date; the Sports count (108) differs from the saved 105 and is unreconciled. |
| 5. Sports | Stop multiples 1.5–3.5 x ATR all lost (profit factor 0.54–0.80 as reported). Holding-period and threshold sweeps were scripted but their results were not shown; still open. Sports stays Experimental. |
| 6. Sensitivity | Spike V1 only: profit factor 1.085–1.176 across seven nearby settings on the full history. That describes V1, not any V2, and is not out-of-sample evidence. Other researchers are open. |
| 7. Chronology | Decisions are point-in-time in the engines (confirmed by code and tests). **The claim that the July 2024–December 2026 period stayed untouched is false**: every sweep above and every earlier candidate study ran over it. No result in this project is fresh validation. |
| 8. Sum vs compounded | **Confirmed against saved records.** Profit factor and compounded return for all seven V1 runs match what is saved. A sum of trade percentages is not a portfolio return; the saved curve is the equal-weight average of every open trade each session, compounded, with no cash limit. |

### Saved V2 candidates

Six candidates were implemented exactly as described under "Exploratory findings", each as a new rule set beside its V1 (`src/researchers/<name>/v2.ts`), replayed once over the full history, checked trade by trade and curve point by curve point by an independent script (zero differences), and appended as four new permanent records each. V1 records are untouched. Each V2 run record also carries the comparison below.

"Before" and "from" split closed trades by entry date at July 1, 2024. Because that later period was already examined, **both columns are in-sample**. PF is profit factor.

| Researcher | V1 net / PF | V2 net / PF / max drawdown | V2 trades (unresolved) | V2 PF before / from | V1 PF before / from |
|---|---|---|---|---|---|
| Day-2-Day | −93.08% / 0.911 | −10.57% / 1.254 / 55.70% | 2,667 (0) | 1.273 / 1.242 | 0.811 / 0.976 |
| Short-Term Spike | +136.44% / 1.095 | +39.79% / 1.338 / 47.83% | 2,900 (10) | 1.462 / 1.264 | 1.115 / 1.079 |
| BYOB | +80.16% / 1.173 | +37.46% / 1.367 / 53.75% | 398 (4) | 1.320 / 1.422 | 1.045 / 1.371 |
| Long-Term | +50.73% / 1.223 | +49.50% / 1.256 / 28.08% | 1,342 (7) | 1.122 / 1.307 | 0.962 / 1.330 |
| Popular | −6.73% / 1.064 | +123.60% / 1.256 / 27.65% | 1,461 (23) | 1.237 / 1.275 | 1.126 / 1.017 |
| C&E | −1.30% / 0.968 | +36.32% / 1.141 / 12.42% | 602 (7) | 1.382 / 1.016 | 1.021 / 0.903 |

What these do and do not show:

- **Day-2-Day V2** has a positive average trade but its combined curve still lost 10.57%: days with few trades and large losses outweigh the many small gains. A profit factor above one did not make it profitable. Opening costs for stocks gapping down are also likely above the 0.05% used.
- **Short-Term V2 and BYOB V2** have better profit factors than V1 but lower combined returns and (for Spike) a deeper drawdown. They are not improvements on the measure the graph shows.
- **Long-Term V2** is roughly unchanged from V1.
- **Popular V2** is the only large improvement on every measure. It is also the candidate whose filters were tuned most on this same history.
- **C&E V2** earned nearly all of its gain from entries before July 2024; later entries were about break-even (PF 1.016). Its 12-session checkpoint is a candidate, not the owner's 1-week rule.
- **Sports** has no V2: the studied candidate failed (PF 0.943, then 0.786) and was a filter applied after the fact rather than an executable rule set.

Classification: **all six V2 candidates and Sports are Experimental. None is approved for live trading.** They have had one implemented cycle each, not the three the owner asked for, and no unseen data exists yet to qualify any of them. The differences from the figures quoted in chat (for example Day-2-Day "PF 1.407") come from complete session sequences and the real engines; the chat figures are superseded.

Implementation notes that differ from the chat sketches: RSI14 uses simple averages and stays blank across a missing bar; a market gate with missing inputs stays shut; the BYOB smoothed history is used from a stock's first trade; Short-Term and Day-2-Day V2 are setup gates with no weighted score, so the 14-test weight work does not yet apply to them.


## Review sequence
Start with All-Market Intraday Profit: goal, formula, qualification, entry/exit, risk, missed-opportunity audit, and conversion to actual 15-minute inputs. Then review Sports, Popular, BYOB, Short-Term Spike, Long-Term and Consumer & Entertainment individually. This is the order of upgrades, not of testing: all seven departments test in the meantime. Preserve original versions; do not activate reduced-data experiments as full implementations. The registry references individual executable modules; those modules and workflow schedules require separate inspection before implementation.


---
# Addendum — Executable Rules, Universal Governance, Sports & Schedules
Compiled December 27, 2026 from repository source files by Lovable; retained for owner review, not adoption or independent verification.

## Resolved decisions (December 27, 2026)
1. **Departments:** all seven stay active. The earlier five-department focus is withdrawn.
2. **Universal rules:** `universal-v3` is current.
3. **Sports profit check:** replace the flat +0.25% with the 10%-a-year minimum scaled to holding time. This changes a rule, so it is saved as a new Sports version; the existing one is untouched. Not built yet.
4. **Master blueprint:** its Trend, Contrarian, Consistency, Growth, Risk, Lead and Skeptic roles are historical reference only.
5. **Formula count:** 13 saved versions: 12 in the section 2 table plus Sports continuous. All are Experimental; none is approved for live trading.
6. **Forecasts:** required before each entry for all seven departments, added through new versions. Until then predictive accuracy reads "not measured".
7. **Events Calendar and Sports API:** the design below is kept, but new event pulls and athlete-impact work stay paused until sources and effective dates are verified. They do not hold up formula testing.

## 1. Universal Researcher Rules (universal-v3)
Source: src/researchers/universal/ (rules.ts, discovery.ts, evidence.ts, coverage.ts, grading.ts, audits.ts, forecast.ts, forward.ts, standings.ts, exits.ts, regime.ts).
- Broad research, selective buying: inclusive starting numbers govern confidence and audits, never research exclusions.
- Three levels: equal-standing formula versions (numbers are history, not rank); seven department leaders (stock-by-stock and market-mood selection); Lead Researcher (side-by-side, no blending).
- Separate measures, never combined: predictive accuracy (direction, target size, sessions, direction correct, target reached, miss in percentage points, profitable if bought); win rate after costs with 95% Wilson range; profitability/move size (average trade/win/loss, worst loss, profit factor, combined P&L).
- Report from trade 1; collecting/preliminary/stronger labels and likely ranges. Saved runs and forward trades append-only; changes create new version and key.

| Rule | Value | Purpose |
| --- | --- | --- |
| annualHurdle / sessionsPerYear | 10% / 252 | scaled net hurdle (~0.04% 1d, 0.19% 5d, 2.4% 63d) |
| minTradesForGrade | 30 | below: early, measured not passed |
| peerTopShare | 0.20 | top 20% excess over own hurdle; never rescues failed profit check |
| preliminaryOutcomesPerStock | 5 | unseen outcomes, preliminary 95% range, not proof or retirement |
| strongerEvidenceOutcomes | 30 | unseen outcomes per stock to displace version |
| uncertaintyZ | 1.96 | 95% Wilson |
| delayedPurchaseSessions | 21 | one-month audit only |
| formalAuditSessions | 42 | two-month audit including waiting stocks |
| repeatedQualificationEvents / qualificationGapSessions | 3 / 5 | separate occasions trigger audit |
| regimeLookbackSessions / regimeBand | 63 / ±5% | prior-close market mood |
| discoveryFloorShare | 0.5 | half reference move |
| discoveryPercentile / discoveryMinWindows | 0.75 / 20 | learned stock floor may only decrease |
| roundTripCost | 0.001 | floor at least cost plus hurdle |
| streakMinSessions | 3 | consecutive rising closes as one move |
| riskTolerance | 0.10 | max loss increase in joint comparison with clearly higher profit |

Discovery REVIEW_WINDOWS (review only, not trading rules): Day-2-Day 1 session +3%, decisionLagSessions 1; Spike 5 +10%; C&E 5 +8%; BYOB 10 +10%; Popular 15 +15%; Sports 21 +15%; Long-Term 63 +25%. Check smaller moves from half reference, faster stretches within horizon, accumulated gains of at least three rising closes. Learn stock floors Saturdays overall and bull/bear/sideways.
Coverage: retain each stock unless active replacement has ≥30 unseen results, positive net, PF >1 and matches/beats all measures (win rate, average result, average loss, worst loss), or joint comparison (low likely average beats holder average, higher excess return, PF no lower, losses ≤10% larger, higher return per loss). Archive only after every stock replaced plus at least one new stock covered. Matching alone or losing money retires nothing. Sports remains Experimental.

## 2. Exact Executable Formulas — Non-Sports (V1 & V2)
All use raw daily bars, SPY, 0.0005 slippage per side, zero commission, independent hypothetical trades, no cash/slot cap, one open trade per stock, suspectedSplit protection. Missing factors omitted and weights renormalized, never neutral.
| Registry ID | Universe | Formula / Setup | Filters | Stop / Extension / Checkpoint |
| --- | --- | --- | --- | --- |
| day-2-day | Whole market | 0.25M + 0.20V + 0.20H + 0.15N(omitted) + 0.10P + 0.05O + 0.05C | score ≥60; prior close ≥$3; avgVol20 ≥100k; gap 1–8%; prior rvol ≥1.2; ret3 >0; min prior outcomes 2 | same session; open − 1×ATR14; close exit |
| day-2-day-v2 | Whole market | setup gate; score 100−RSI14 not filter | prior close ≥$5; avgVol20 ≥200k; ATR% ≥1.5%; ret3 ≤−4%; RSI14 ≤32; gap −6% to −1% | same session; open −1.5×ATR14; close exit |
| short-term-spike | Whole market | 0.30M + 0.25V + 0.20H + 0.15B + 0.10R | score ≥68; close ≥$3; vol ≥50k; rvol ≥1.5; ATR% ≥1.5%; momAccel >1%; close >open; min prior 2 | stop 2×ATR14; ext 1.2×ATR14 lock 1.001; 3 calendar days; healthy close >entry and ≥SMA5 |
| short-term-spike-v2 | Whole market | setup gate; score 100−RSI14 not filter | close ≥$5; prior avgVol20 ≥100k; RSI14 <30; ret20 <−15%; rvol >1.5 | same as V1 |
| byob | NVDA, AMD, MU, DELL, LRCX, SHOP, AVGO, ASML, ANET, KLAC, STX, LITE, FTNT, MRVL, AMAT | 0.25H + 0.20F(omitted) + 0.15T + 0.10V + 0.10N(omitted) + 0.10R + 0.10I(omitted) | score ≥60; min prior 2; close >SMA20 >SMA50; breakout ≥0.98×hi20 or bounce low ≤1.02×SMA20 and close >open | stop 2×ATR14; ext 1.5×ATR14 lock 1.001; learned checkpoint stock ≥3 wins else all ≥5 wins else 14 calendar days; healthy close >entry and ≥SMA20 |
| byob-v2 | same 15 | V1 with H=100×(wins+2)/(n+5) from trade 1 | same | same |
| popular | Whole market | entry (0.20pop+0.20price+0.10hist+0.10supp)/0.60 or /0.50; exit (0.20fadingPop+0.20fadingPrice)/0.40 | entry ≥65; exit ≥70; close ≥$3; prior avg dollar vol ≥$1M; surge ≥2.5×; dayRet >3%; close >SMA20; rangePos ≥0.7; min prior 2 | stop 2×ATR14; ext 1.5×ATR14 lock 1.001; 21 calendar days until ≥20 closed trades then avg win sessions; healthy close >entry and ≥SMA10; fade exit |
| popular-v2 | Whole market | V1 entry only, no fade exit | adds surge ≤7× and 5-session gain ≤8% | stop 2.5×ATR14 otherwise V1 |
| consumer-entertainment | 57 tickers (ce.ts) | 0.20D(omitted)+0.20C(omitted)+0.20T+0.15V+0.15E(omitted)+0.10R | score ≥70; close ≥$5; avgVol20 ≥50k; close >SMA20 | stop 2×ATR14; ext 1.5×ATR14 lock 1.001; 7 calendar days; healthy close >entry and ≥SMA5 |
| consumer-entertainment-v2 | same 57 | V1 plus calendar and market gates | month 5,6,7,10,11 and SPY close >SMA200 | stop 2.5×ATR14; 12 sessions |
| long-term | Whole market | unweighted (trendConsistency+resilience)/2; official weights unconfirmed | score ≥70; close ≥$10; avgVol20 ≥100k; close >SMA50 >SMA200; 63d excess vs SPY ≥10%; close ≥0.98×hi63; splitLookback 200 | stop 2.5×ATR14; ext 2×ATR14 lock 1.001; 3 calendar months; healthy close >entry and ≥SMA50 |
| long-term-v2 | Whole market | V1 plus market gate | SPY close >SMA200 | stop 3.5×ATR14; checkpoint unchanged |

## 3. Sports Researcher Executable Rules
Sources: src/sports-research/formula-v0.ts and continuous/{setups,horizons,grading,decisions}.ts.
Event V0: Company Role → League → Event inheritance; overrides require evidence note. Broadcaster 3d, apparel 5d, betting 2d, venue 3d, sponsor 3d. role_weight=1, stage_weight=1, min_history=3, min_confidence=0.6. confidence=clamp01(meanReturn>0 ? positiveHitRate×roleWeight×stageWeight×(0.5+0.5×clamp01(volRatio/2)):0). Missing history or volume: no_signal.
Continuous SETUP_PARAMS_V1:
- volatility_breakout: 20-session range/prior ATR20 ≤4.5, close > prior 20-session high, rvol20 ≥1.5, RS50 >0.
- pullback_in_trend: close >SMA50, RS50 >0, RSI14 ≤45, low ≤EMA20, low ≥min(prev low, prev2 low), confirmed calm up close (rvol20 <2) or higher pivot close.
- Health close >EMA9 and RSI14 ≥50; horizons [2,3,5,10,20,40,60,120,252] sessions; ratchetTrailStop highestSinceActivation−2×ATR14 never decreases.
- Empirical Bayes SHRINKAGE_K=2 global→role→ticker; percentile curve grade; dual gate expectedNet >0.0025, PF >1, grade ≥80 (to be replaced in a new version; see Resolved decision 3).

## 4. Automated Researcher Schedules
- After each 15-minute pull, every department looks at the day so far (watching only). It cannot fail or delay collection.
- sip-close.yml: weekdays 20:30 and 21:30 UTC, so 4:30 PM Eastern all year; the other start only makes up what is missing. SIP reconciliation, raw daily files, then all seven departments on raw prices.
- daily-bars.yml: weekdays 22:30 UTC, the later daily price sync.
- weekly-archive.yml: Saturday 7:00 AM Eastern all year: screening hindsight audit, then Google Drive backup, then cleanup only if every finished week passed its audit.
- historical-recovery.yml: started by hand, separate from every live schedule.
- sports-intraday.yml: weekdays 2,17,32,47 13–21 UTC plus hourly checkpoint 7 14–21 UTC; working DB budget 430 MB.
- researcher-review.yml: after Daily bars backup sync; bun run research:daily -- --write; frozen versions, decisions, append forward trades data/research/forward/, data/research/reviews/<date>.json, public/data/departments.json; no DB rows or orders.
- researcher-weekend.yml: Saturday 18:00 UTC deep --mode deep --write (whole history discovery, stock floors, one/two month audits, version comparisons); Sunday 14:00 UTC prep --mode prep --write (finishes any Saturday audit, backup or review left undone, then one weekend summary).

## 5. Additional Reference Files
- docs/ASTR_UNIVERSAL_RESEARCHER_RULES.md (universal-v3)
- docs/ASTR_HOLDING_BENCHMARKS.md (historical-holding-benchmarks:v1)
- docs/SPORTS_CONTINUOUS.md, docs/SPORTS_BACKTEST.md, docs/SPORTS_HISTORY.md, docs/SPORTS_RESEARCHER_ROADMAP.md
- docs/research-evidence/ (50+ exploratory scripts, audits and study logs; manifest.json)
- src/researchers/AGENTS.md (engine, ledger and discovery invariants)


## Events Calendar — shared researcher logic (2026-12-27)

User-approved design; implementation of ingestion, expandable categories and research integration remains pending.

- ASTR's navigable calendar is shared by all researchers, not exclusive to Sports. Refresh event records when ASTR updates; retain historical records for backtesting.
- Six daily expandable categories: NBA, NFL, WNBA, MLB, college basketball, and General News & Events. Each date displays compact category names and counts; selecting a category reveals its individual records.
- Sports categories retain league-specific games, scores/results, season milestones, drafts, championships, player news, injuries, contracts, sponsorships and other relevant developments. Do not discard routine games merely because their stock impact is unknown.
- General News & Events is selective across industries: material company, economic and other major developments, including significant sports business news and championship-level reports (e.g. Super Bowl or NBA championship), not routine game scores or every numbered finals game. A particularly significant game may qualify on its own merits.
- A hypothetical Kevin Durant–Nike contract termination belongs in NBA and General News & Events. Store one canonical event with multiple category memberships; count it once in research, while allowing it to appear in both category views. This is an illustrative scenario, not a factual report.
- Associate stocks with potentially relevant leagues, teams, companies and events through evidence-backed many-to-many relationships (ownership, sponsorship, broadcasting, merchandise, venues, etc.). A relationship is not an automatic buy/sell signal; no assumed direction from wins or losses.
- Preserve event occurrence time, public announcement/publication time, ASTR discovery/availability time, source and relevant stock associations. Scheduled events may be known in advance; unexpected events become usable only when available. Respect delayed feeds (including the assumed 24-hour NewsAPI developer delay); never leak later information into earlier backtest decisions.
- Researchers can test pre-event, event and post-event returns, volume and recurring relationships using chronological out-of-sample validation and the existing resolution policy. Separate retrospective event-impact analysis from actionable point-in-time predictions; avoid duplicate event weighting and unsupported causal claims.
- Calendar presentation filtering must not remove underlying sports records from research. Exact significance criteria, event pull cadence, API budgets, historical coverage and operational integration remain to be reviewed separately. No new automated pulls are authorized by this documentation change.


### Sports API collection and athlete-impact research (2026-12-27)

- Prioritize consistent core fields across NBA, NFL, WNBA, MLB and college basketball: event date, start time when available (with timezone), league, game/event identity, participating teams, score, game status, venue/location, broadcaster/network/platform, and competition stage.
- Retain available historical games and scores, including enrichment of existing historical milestones. Collect useful supplemental information where consistently available, including player statistics, standout performances, player-of-the-game/MVP awards and team information. Do not require every player or every optional field. Mark unavailable fields explicitly; do not fabricate values. Prioritize important missing core fields for later recovery.
- Research hypothesis: exceptional performances by commercially influential athletes (e.g., LeBron James) may have different stock associations from comparable performances by other athletes (e.g., Tyrese Maxey). Maintain evidence-backed, time-valid athlete-to-company relationships (endorsements, ownership/investments and other commercial ties), and test performance magnitude, athlete-specific influence, stock returns and volume against appropriate baselines. Do not assume positive returns or causation. Use point-in-time information and chronological out-of-sample validation.
- SportsDB collection is to be staged, not started yet. Proposed working ceiling 25 requests/minute under the assumed 30/minute provider limit; account for all SportsDB calls, response caps and incomplete historical coverage. No new automated pulls authorized yet. Exact historical range, endpoint coverage and scheduling remain to be finalized.


### Shared calendar: researcher submissions (2026-12-27)

Every researcher must be able to independently discover and submit relevant historical, current or upcoming events to the shared Events Calendar, as well as read events submitted by other researchers. Record the submitting researcher(s), supporting source/evidence, event date and status, publication and discovery/availability timestamps, potentially affected stocks and category memberships. Merge duplicate discoveries into a single canonical event while preserving each researcher's attribution and evidence; do not double-count events in backtests. Preserve point-in-time availability and distinguish hypotheses from verified facts. This is a required future capability, not an assertion that the submission workflow is already implemented.


### Consolidated Sports Researcher stock-to-event inventory (2026-12-27)

Documentation only; no ingestion or implementation authorized. Combine the original NBA, WNBA, MLB and NCAA Division I men's/women's basketball framework with NFL as a supplemental commercial calendar and other sports only for documented relevant relationships. Retain routine games in the shared calendar; link each canonical event once to all applicable tickers. Broadcasters match actual carriage, teams match all games, venues match hosted games, athletes match dated endorsements and participation, sportsbooks match offered slates, and merchandise/retail match documented releases or milestones. Historical coverage target July 27, 2020 onward, bounded by actual relationship and listing dates; future monitoring uses the same selectors while active. Saved price endpoints are provisional, not proof of delisting. Preserve existing researcher thresholds and point-in-time rules. No blanket assignment for unresolved names. All rows below are candidate research leads, not independently verified contracts; existing cited evidence is retained separately. Verify effective dates and sources before enabling collection. Do not infer stock direction or causation.

| Ticker | Candidate event selector (historical and future) | Provisional price start | Provisional price end |
|---|---|---|---|
| DKNG | DraftKings sportsbook offered NBA WNBA MLB NFL NCAA games; Super Bowl and March Madness | 2020-07-27 | open |
| FLUT | FanDuel sportsbook offered games; FanDuel TV and NBA partnerships | 2024-01-30 | open |
| PENN | Barstool Sportsbook then ESPN BET then successor brand; offered games by date | 2020-07-27 | open |
| CZR | Caesars Sportsbook offered games; Caesars Superdome NFL home games | 2020-07-27 | open |
| MGM | BetMGM offered games; MGM Resorts NBA Summer League historical title sponsorship | 2020-07-27 | open |
| WYNN | WynnBET offered games only during operating dates; no blanket future pull | 2020-07-27 | open |
| RSI | BetRivers and PlaySugarHouse offered games | 2020-07-27 | open |
| BALY | Bally Bet offered games; distinguish Bally Sports naming license from ownership | 2020-11-09 | open |
| ACEL | No established core league game selector; gaming venue announcements only | 2020-07-27 | open |
| LNW | Sports betting technology contracts if documented; distinguish divested OpenBet | 2020-07-27 | 2025-11-12 |
| GENI | NFL official data; NCAA LiveStats participating games; NBA and MLB technology contracts | 2020-10-16 | open |
| SRAD | NBA WNBA MLB official data rights and covered games by contract | 2021-09-14 | open |
| LVS | No direct core league game selector; do not attribute Mavericks ownership of shareholders to company | 2020-07-27 | open |
| MCRI | BetMonarch offered games in Colorado where documented | 2020-07-27 | open |
| RRR | STN Sports offered games in Nevada | 2020-07-27 | open |
| NKE | NBA WNBA MLB NFL uniform contracts; LeBron James Kevin Durant Caitlin Clark A'ja Wilson; Duke Kentucky Oregon basketball | 2020-07-27 | open |
| UAA | Maryland Auburn historical Notre Dame basketball; Stephen Curry and Curry Brand only during contract; MLB historical footwear | 2020-07-27 | open |
| UA | Same commercial selectors as UAA | 2020-07-27 | open |
| LULU | Jordan Clarkson historical ambassador; licensed Fanatics NFL apparel launch if verified; no blanket games | 2020-07-27 | open |
| DECK | HOKA athlete events primarily running outside core scope; no core game selector established | 2020-07-27 | open |
| ONON | No core game selector established; tennis and running outside scope | 2021-09-15 | open |
| SKX | Joel Embiid Julius Randle Terance Mann basketball endorsement windows | 2020-07-27 | 2025-09-11 |
| COLM | No core game selector established; outdoor sports not equivalent to basketball | 2020-07-27 | open |
| FL | NBA All-Star retail activations; NBA partnership and sneaker launches | 2020-07-27 | 2025-09-05 |
| DKS | WNBA official sporting goods retail partnership; NCAA tournament merchandise; Little League outside core | 2020-07-27 | open |
| HIBB | Basketball sneaker launches and documented athlete activations; historical only if acquired | 2020-07-27 | 2024-07-24 |
| BGFV | Seasonal baseball and basketball equipment sales; no specific game relationship established | 2020-07-27 | 2025-10-01 |
| VFC | Vans and North Face primarily outside core; historical licensed sports apparel only if owned at date | 2020-07-27 | open |
| RL | MLB licensed collections including Yankees Dodgers Cubs Cardinals; launches and postseason for licensed teams | 2020-07-27 | open |
| LEVI | San Francisco 49ers home games at Levi's Stadium; Super Bowl LX 2026 | 2020-07-27 | open |
| WWW | No core game selector established; Saucony running outside scope | 2020-07-27 | open |
| SHOO | No established core game selector; verified athlete collaborations only | 2020-07-27 | open |
| AEO | College NIL campaigns and licensed collegiate apparel launches; participating athletes only | 2020-07-27 | open |
| URBN | Licensed team apparel drops if documented; no blanket games | 2020-07-27 | open |
| DIS | ABC ESPN ESPN2 Disney+ actual sports broadcasts; Orlando Magic jersey sponsorship; NBA Christmas and Finals; women's NCAA tournament | 2020-07-27 | open |
| CMCSA | NBC Peacock NBA from 2025-26 and WNBA from 2026; NFL Sunday Night Football; Big Ten basketball; distinguish spun-off networks | 2020-07-27 | open |
| FOXA | FOX FS1 FS2 actual MLB NFL Big East Big Ten basketball broadcasts; World Series; Super Bowl only assigned years | 2020-07-27 | open |
| FOX | Same commercial selectors as FOXA | 2020-07-27 | open |
| WBD | TNT TBS truTV NBA through 2024-25 US rights; NCAA men's tournament; MLB postseason TBS; ownership dates | 2022-04-11 | 2026-10-05 |
| PARA | CBS Paramount+ NFL NCAA men's tournament and WNBA games during ownership dates | 2021-02-12 | open |
| PSKY | CBS Paramount+ NFL NCAA men's tournament WNBA games after merger effective date | 2025-08-07 | 2026-10-05 |
| ROKU | MLB Sunday Leadoff games from 2024; Roku Sports Channel rights by date | 2020-07-27 | 2026-11-06 |
| FUBO | Games actually distributed on subscribed channels by market; carriage changes; distinguish distributor from rights owner | 2020-10-08 | open |
| AMZN | Prime Video NFL Thursday Night Football; WNBA from 2021; NBA from 2025-26 including Cup and Play-In | 2020-07-27 | open |
| AAPL | Friday Night Baseball from 2022; Apple Music Super Bowl halftime sponsorship from 2023 | 2020-07-27 | open |
| GOOGL | YouTube NFL Sunday Ticket from 2023; Google Pixel WNBA ESPN coverage sponsorship | 2020-07-27 | open |
| NFLX | NFL Christmas games from 2024; MLB opening event only if rights verified | 2020-07-27 | open |
| SONY | MLB The Show launches cover athlete announcements and licensed MLB milestones | 2020-07-27 | open |
| SPOT | No core game selector; sports podcast deals and sports audio campaigns only | 2020-07-27 | open |
| NWSA | Foxtel/Kayo Australian sports carriage during ownership; not Fox US broadcast rights | 2020-07-27 | open |
| SIRI | NBA WNBA MLB NFL NCAA basketball radio broadcasts actually carried | 2020-07-27 | open |
| WMG | Halftime artist appearances only where label rights and artist association documented | 2020-07-27 | open |
| IMAX | Specific live sports cinema screenings; NBA Finals screenings if documented | 2020-07-27 | open |
| CALY | Golf equipment tournaments outside core; verify ticker succession before assigning | 2020-07-27 | open |
| GOLF | Titleist FootJoy golf events outside core | 2020-07-27 | open |
| PTON | NBA WNBA fitness content partnership announcements and licensed content releases | 2020-07-27 | open |
| BOWL | Professional Bowlers Association outside core; verify name and ticker changes | 2021-12-16 | 2024-12-11 |
| XPOF | No established core game selector | 2021-07-23 | open |
| LTH | No established core game selector; owned endurance events outside core | 2021-10-07 | open |
| PLNT | Team sponsorship campaigns if documented; no blanket games | 2020-07-27 | open |
| VSTO | Outdoor equipment; no established core game selector | 2020-07-27 | 2024-11-26 |
| SWBI | Shooting sports outside core; no established core game selector | 2020-07-27 | open |
| HOG | Milwaukee Bucks historical jersey sponsorship 2017-2020; games only within verified term | 2020-07-27 | open |
| THO | RV and tailgating promotions only if specific contract documented | 2020-07-27 | open |
| WGO | RV and tailgating promotions only if specific contract documented | 2020-07-27 | open |
| MSGS | New York Knicks all games; Rangers outside core; ownership dates | 2020-07-27 | 2026-10-26 |
| MSGE | Knicks home games at MSG; Big East tournament; other college basketball at MSG | 2020-07-27 | open |
| BATRA | Atlanta Braves all games; Truist Park events; historical tracking-stock corporate lineage | 2020-07-27 | open |
| BATRK | Same commercial selectors as BATRA | 2020-07-27 | open |
| MANU | Soccer fixtures outside core; no automatic core game pulls | 2020-07-27 | open |
| TKO | UFC WWE outside core; no automatic core game pulls | 2020-07-27 | open |
| LYV | Ticketmaster ticketed NBA WNBA MLB NFL NCAA events by venue and contract; ticket on-sale dates | 2020-07-27 | open |
| EDR | On Location NFL Super Bowl hospitality and NCAA events during ownership; verify divestiture | 2021-04-29 | 2025-03-21 |
| FWONA | Formula One outside core | 2020-07-27 | open |
| FWONK | Formula One outside core | 2020-07-27 | open |
| FUN | No established core game selector; theme parks not sports venues | 2020-07-27 | open |
| CHDN | TwinSpires historical sportsbook offered games during operating dates; horse racing outside core | 2020-07-27 | open |
| PEP | Gatorade NBA WNBA MLB NFL partnerships; Pepsi Super Bowl halftime through 2022; G League naming partnership | 2020-07-27 | open |
| KO | NCAA March Madness sponsorship; MLB and NBA team beverage contracts by venue; Powerade athlete ties | 2020-07-27 | open |
| STZ | Modelo college football outside core; Corona MLB team partnerships where documented | 2020-07-27 | open |
| TAP | Miller Lite Coors Light team and venue sponsorships; Coors Field Rockies home games | 2020-07-27 | open |
| MNST | Documented athlete or team sponsorships only; action sports outside core | 2020-07-27 | open |
| CELH | MLS outside core; documented NBA athlete endorsements and team deals only | 2020-07-27 | open |
| F | Detroit Lions home games at Ford Field; Ford sponsorship events by contract | 2020-07-27 | open |
| GM | Chevrolet MLB sponsorship and All-Star MVP vehicle award historical; NCAA campaigns | 2020-07-27 | open |
| TM | Houston Rockets home games at Toyota Center; NFL automotive partnership from 2023 | 2020-07-27 | open |
| HMC | Anaheim Honda Center primarily NHL outside core; NCAA basketball games there when scheduled | 2020-07-27 | open |
| CCEP | Local bottling territory sponsorships only; do not inherit US Coca-Cola rights automatically | 2020-07-27 | open |
| DEO | NFL spirits sponsorship from 2021; Crown Royal and Captain Morgan campaign events | 2020-07-27 | open |
| T | WNBA All-Star title sponsorship; NCAA March Madness sponsorship; Dallas Cowboys AT&T Stadium home games | 2020-07-27 | open |
| VZ | NFL official network sponsorship; NBA historical partnerships and arena connectivity announcements | 2020-07-27 | open |
| CHTR | Spectrum SportsNet Lakers games; SportsNet LA Dodgers games; distribution territory | 2020-07-27 | open |
| BWA | Indianapolis 500 trophy outside core; no core game selector | 2020-07-27 | open |
| TPR | Coach athlete fashion campaigns if documented; no established game selector | 2020-07-27 | open |
| TTWO | NBA 2K releases cover athletes NBA 2K League; NBA licensing; WWE outside core | 2020-07-27 | open |
| HAS | Starting Lineup sports figures and licensed athlete product launches if applicable | 2020-07-27 | open |
| GME | NBA 2K Madden MLB The Show releases and sports game retail promotions; not individual games | 2020-07-27 | open |
| EA | Madden NFL and College Football releases; NFL draft cover athletes Super Bowl promotions; college football outside core | 2020-07-27 | 2026-08-04 |
| MAT | Licensed sports-themed products and athlete collaborations if documented | 2020-07-27 | open |
| EBAY | Sports trading card releases and auctions; NBA MLB NFL rookie debuts and milestones only where collectible link documented | 2020-07-27 | open |

Additional consolidated leads: Super Bowl LXI February 14, 2027: ESPN/ABC/Disney+ (DIS), IMAX theatrical screenings (IMAX), Apple Music halftime (AAPL), NFL uniforms (NKE); Fox is not the assigned broadcaster. Historical Super Bowl LIX (2025) Fox and LX (2026) NBC. Sources supplied in discussion: https://www.espn.com/nfl/story/_/id/47819308/super-bowl-2027-espn-how-watch-schedule-facts and https://abc.com/news/8187410a-e2f7-4a5e-a0c7-cd1d66b13164/category/1138628 . Treat these as source leads pending verification. Preserve out-of-core candidates: MANU soccer, TKO UFC/WWE, FWONA/FWONK Formula One, CHDN Kentucky Derby and owned-track racing, CALY/GOLF golf, BOWL bowling, MSGS Rangers NHL, EDR historical UFC/WWE and hospitality, CMCSA Olympics. No automatic expansion of core pulls. Broad collection proposal: complete NBA/WNBA/MLB/NFL game calendars and commercially relevant NCAA men's/women's games; exact API scope remains pending authorization. Source inventory: data/sports/stock-event-candidates-v2.json; all 100 profiles included above. Collection remains disabled.
