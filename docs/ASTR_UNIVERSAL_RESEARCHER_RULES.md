# Universal researcher rules (universal-v2)

December 25, 2026. Code: `src/researchers/universal/`. `universal-v1` (same day, earlier) is superseded: it called a profitable-trade rate "predictive reliability", let five unseen results take a stock away, and could archive a version that was only matched.

## Principles
- **Broad research, selective buying.** Every starting number is deliberately low and inclusive. Numbers decide how much weight a result gets and when an audit is raised. No grading, profit, ranking or trading threshold removes a stock from research.
- **Early visibility.** Every measure is reported from the first finished trade.
- **No overclaiming.** Small samples carry a likely range and a label; nothing here is called proof, and no verdict retires a formula.

## Three levels
- **Formula versions** keep their own history, results and strengths. Version numbers are history, not rank.
- **Department leaders** (seven) grade every version on the same rules and decide stock by stock, and by market mood, which version to rely on.
- **Lead researcher** sees the departments side by side. It blends no results and changes no formula.

## Three measures, never merged
| Measure | What it is | Where |
| --- | --- | --- |
| Predictive accuracy | Share of a formula's **explicit forecasts** (stock, direction, size of move, number of sessions) whose stated target was reached on later closes. Stated whether or not the stock was bought. | `forecast.ts` |
| Win rate | Share of finished recommendations that made money after costs, with its likely range (Wilson, 95%). | `grading.ts`, `reliability.ts` |
| Profitability / move size | Average trade, average win, average loss, worst loss, profit factor, combined P&L. | `grading.ts` |

No saved version states a forecast target yet, so predictive accuracy shows "not measured" for all 13; a win rate is never shown in its place. A combined ranking percentage is deferred until its definition is validated.

## Starting benchmarks (provisional)
| Number | Start | Meaning |
| --- | --- | --- |
| Yearly rate behind the holding-time minimum | 10% | About 0.04% for one session, 0.19% for five, 2.4% for 63. A researcher may test and refine its own. |
| Finished trades for a preliminary formula grade | 30 | Below it the stage is "early": measured and learned from, not passed. |
| Unseen results in one stock for a preliminary figure | 5 | Shown with its likely range (5 of 5 is roughly 57% to 100%). Earlier results are still collected. |
| Unseen results for stronger evidence | 30 | The least that can take a stock away from another version. A milestone, not a research gate. |
| "Qualified for months" | 21 sessions | Raises an audit only. |
| Formal two-month audit | 42 sessions | The same audit marked formal; runs beside the one-month one. Also covers stocks still waiting, before any purchase. |
| Discovery floor | Half the reference move | Where a department starts looking for smaller moves. Each stock may earn a lower floor of its own; never a higher one. |
| Consecutive gains | 3 rising closes | Their total is weighed like a single move. |
| "Repeatedly qualified" | 3 separate occasions | Qualifying days within 5 sessions of each other are one occasion. Raises an audit only. |

## Grading
1. **Profit check (absolute).** Positive average net return; above the minimum for the time actually held; profit factor above 1.0; a combined P&L that made money.
2. **Peer check (relative, second check only).** Top fifth of saved formulas by how many times its own minimum it earns per trade. It never rescues a failed profit check.
3. **Unseen results.** History a formula was built on earns at most "passes on saved history; awaiting unseen results". Passing again on trades entered after the version was frozen is "passes on unseen results so far (provisional)".

## Coverage preservation
- A version keeps a stock where it has made money unless another version that is itself staying has at least 30 unseen results there, a net gain and gains above losses, and either:
  - is at least as good on **each** measure (win rate, average result, average loss, worst loss), or
  - wins the **joint comparison**: even the low end of its likely average result beats the holder's average; it earns more above the minimum for the time each holds; its gains-over-losses is no lower; its losses are at most 10% larger; and it earns more per unit of loss. A lower win rate alone no longer blocks a clearly more profitable version. A close call keeps both.
- A version may be archived only when every stock it had is covered **and** the covering versions reach at least one stock it never did. Matching alone, or losing money, retires nothing. Archived is never erased.
- Sports (-57% on saved history) stays active and Experimental; its failures are learning material.

## Discovery: what gets investigated (`discovery.ts`)
The reference moves (Day-2-Day +3% in 1 session, Short-Term +10% in 5, Consumer & Entertainment +8% in 5, BYOB +10% in 10, Popular +15% in 15, Sports +15% in 21, Long-Term +25% in 63) are reference points, not cut-offs. At every close each department also finds:
- **Smaller moves**, from half the reference move (Short-Term: +5%).
- **Faster moves**: the gain is measured over every stretch up to the reference holding time, so +5% in one day is found that day, not five days later.
- **Consecutive gains**: three or more rising closes in a row whose total reaches the floor, however long the run, even when no single day did.
- **Each stock's own floor**, learned on Saturdays from that stock's past best gains over the holding time (overall and per market mood). It can only go lower than the starting floor, never below a round trip's cost plus the holding-time minimum.
- **Validation**: for every move found, what the stock did over the holding time afterwards (share still up with its likely range, average result, best and worst close on the way, sessions to the best close), by kind of move and market mood. On history this is examined evidence; moves found after a floor was learned are its unseen test.
A move is reported once per holding time. Nothing here trades, and nothing here can stop a stock being researched.

## Predictive accuracy
Scored only against an explicit forecast, with four results kept apart: direction right, target reached, size of the miss in percentage points, and (when it was also bought) whether the trade made money.

## Schedule
| When | What |
| --- | --- |
| Weekdays, after the final price sync | Daily review: results, forward trades, missed reference moves, discovery found today, what last holding-time's discoveries went on to do, audits. |
| Saturday 18:00 UTC (unchanged; Drive backup now runs at 7 PM Eastern) | Deep review (`bun run research:weekly -- --mode deep --write`): whole-history discovery and validation, each stock's floor, full one-month and two-month audits, version-by-version comparisons. |
| Sunday 14:00 UTC | Prep (`--mode prep`): finishes Saturday's work if it did not complete, lists weekday reviews that never ran, sets out what each department carries into the week. |
Measured on December 26, 2026: each run about one minute and 1 GB of memory; weekend output about 0.45 MB, no database rows.

## Decisions, forward results and the daily review
- **Decisions.** Every department records each decision (looked at, qualified or not, bought or not, and why): the swing engine, Short-Term, both Day-2-Day engines, and Sports through the evaluations its replay already saves. The recorder only listens; a test checks results are identical with and without it.
- **Forward paper results.** A version's saved run date is its freeze date. Each day every frozen version is re-run on the price history; trades entered after the freeze date are its unseen results. Finished ones are appended once to `data/research/forward/<id>.json` and never rewritten (a recomputed trade that disagrees is counted, not applied).
- **Daily review** (`bun run research:daily -- --write`, workflow "Daily researcher review", started when the later GitHub daily price sync finishes): today's finished trades; smaller, faster and consecutive-gain moves found today; moves that finished today and were missed, with the rule that turned them away; stocks bought only after qualifying for a month; stocks that qualified on three separate occasions and were never bought; the earlier-exit study. Output: `data/research/reviews/<date>.json` and the Research Lab's `public/data/departments.json`. Ideas are tested by replaying a new version; a saved version is never edited.
- "A move worth asking about" per department (`REVIEW_WINDOWS` in `src/researchers/universal/discovery.ts`) is a starting definition for the review only, not a trading rule.

## Exits
Protective stops never loosen once tightened. Separately, the earlier-exit study replays each finished trade's recorded closes to ask whether selling sooner would have paid more. Its answer is a hypothesis for a new version.

## Price feeds (checked with the live read-only keys on December 25, 2026)
- All-exchange history (daily and fifteen-minute, back to July 2020): returned normally.
- All-exchange prices from the last fifteen minutes: refused with "subscription does not permit querying recent SIP data". A refusal, not a charge; the account has no pay-per-request data pricing.
- Single-exchange live prices and the fifteen-minute-delayed all-exchange feed: returned normally.
- Training uses the all-exchange history, cross-checked against single-exchange history; anything live uses single-exchange.

## Not built yet
Explicit forecast targets in each formula (so predictive accuracy can be measured); per-researcher candidate formulas and thresholds; the five-year chronological training on the standardized raw history.
