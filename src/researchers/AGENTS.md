# Researcher engines

- Researchers after Sports live in `src/researchers/<name>/` on the shared `market.ts` (dense session-aligned bars, NaN for absent) and `curve.ts`; each saves four append-only `researcher_results` records (formula, run, curve, trades) so results survive market-history cleanup.
- Every qualifier is an independent hypothetical trade (no slot or cash caps, no maximum hold); missing factor inputs are omitted and weights renormalised, never scored neutral.
