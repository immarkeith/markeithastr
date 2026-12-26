# Researcher engines

- Researchers after Sports live in `src/researchers/<name>/` on the shared `market.ts` (dense session-aligned bars, NaN for absent) and `curve.ts`; each saves four append-only `researcher_results` records (formula, run, curve, trades) so results survive market-history cleanup.
- Every qualifier is an independent hypothetical trade (no slot or cash caps, no maximum hold); missing factor inputs are omitted and weights renormalised, never scored neutral.
- Swing researchers are rule sets on `engine.ts` (`runSwingReplay`), listed in `registry.ts`, which `scripts/researcher-run.ts` runs; a saved key is permanent, so any rule change is a new version and key, never an edit to a saved one.
- Same-session researchers decide only from data through the prior close plus the opening price, so nothing from the traded session leaks into its own signal.
- A gate whose input is absent stays shut, and refinement tests run on these stateful engines, never as per-bar scans (overlapping windows are not trades).
- `universal/` holds the rules every department is graded on (holding-period hurdle, peer rank as a second check only, per-stock reliability from finished results, coverage preservation, exit and qualification audits); it reads results and never edits a saved version, so a rule change there is a new rules version, not a regrade in place.
- Win rate, profitability and predictive accuracy (`universal/forecast.ts`, explicit forecast targets only) are separate measures: never label one as another or merge them into one percentage, because a profitable-trade rate was once mislabelled as predictive reliability.
- Universal numbers weight evidence and raise audits; none may remove a stock from research. Small samples carry `likelyRange` and an evidence label; only 30 or more unseen results can take a stock from another version, and archiving also requires added coverage.
- Every replay accepts a listen-only `observe` and must give identical results with or without it; Sports decisions come from its saved evaluation records (`continuous/decisions.ts`).
- Forward results (`data/research/forward/`) are append-only: `mergeForward` never rewrites a finished trade. `scripts/researcher-daily.ts` writes repository files only, never database rows.
- Discovery (`universal/discovery.ts`) decides what is investigated, never what is bought: a learned per-stock floor may only go below its department's starting floor, because learning must widen research, not narrow it. Moves are found at the close they show, from earlier prices only.
