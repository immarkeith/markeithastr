# Universal researcher rules (universal-v1)

December 25, 2026. Code: `src/researchers/universal/`. Standings for the site: `bun run research:review --write` (reads saved exports only).

## Three levels
- **Formula versions** keep their own history, results and strengths. Version numbers are history, not rank.
- **Department leaders** (seven) grade every version on the same rules and decide stock by stock, and by market mood, which version to rely on.
- **Lead researcher** sees the departments side by side. It blends no results and changes no formula.

## Grading
1. **Profit check (absolute).** At least 30 finished trades; positive average net return; that average above the minimum for the time actually held; profit factor above 1.0; and a combined P&L curve that made money. The minimum is what a 10% yearly rate earns over the average holding time: about 0.04% for one session, 0.19% for five, 2.4% for 63.
2. **Peer check (relative).** Among every saved formula, ranked by how many times its own minimum it earns per trade, it must be in the top fifth. A high rank never rescues a failed profit check and proves neither profit nor reliability.
3. **Unseen results.** History a formula was built on, or that was examined during its studies, can earn at most "passes on saved history; awaiting unseen results". The profit check must pass again on trades entered after the version was frozen. None exist yet, so every version remains Experimental.

## Reliability and coverage preservation
- A percentage is **validated predictive reliability**: the share of a version's finished recommendations in one stock that made money after costs, on results it had never seen (at least five). It is never the formula's own score or confidence.
- A version keeps a stock where it has made money unless another version that is itself staying covers the same stock with a validated percentage at least as high and no worse average or worst loss. Uncertain evidence takes nothing away.
- A version can be archived only when it keeps no stock at all. Archived is never erased.

## Exits
Protective stops never loosen once tightened (unchanged in the engines). Separately, the earlier-exit study replays each finished trade's recorded closes to ask whether selling sooner would have paid more. Its answer is a hypothesis for a new version.

## Daily review
After each close, per version: today's finished recommendations and whether they came true; moves that finished today and were missed, with the rule that turned them away; stocks bought only after qualifying for a month or more; stocks that qualified at least three times and were never bought; the earlier-exit study. Ideas raised are tested by replaying a new version; a saved version is never edited.

## Price feeds (checked with the live read-only keys on December 25, 2026)
- All-exchange history (daily and fifteen-minute, back to July 2020): returned normally.
- All-exchange prices from the last fifteen minutes (latest bar, latest quote, snapshot, or a range ending now): refused with "subscription does not permit querying recent SIP data". A refusal, not a charge; the account has no pay-per-request data pricing.
- Single-exchange live prices and the fifteen-minute-delayed all-exchange feed: returned normally.
- Training uses the all-exchange history, cross-checked against single-exchange history; anything live uses single-exchange. The paper keys are refused by the price service, so price reads use the live read-only keys.

## Not built yet
Decision logging for the two Day-2-Day engines and Sports; forward paper trades feeding the unseen tier; the scheduled after-close run; per-researcher candidate formulas and the five-year chronological training on the standardized raw history.
