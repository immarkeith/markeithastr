# Sports continuous specialist and targeted intraday data

## Scope

The continuous Sports Researcher is paper-only. It monitors the approved 100-stock starting universe every stored exchange session, evaluates each qualifying opportunity independently, and never places orders or applies cash/position-slot limits. The starting population is not a cap.

`data/sports/continuous-v1.json` is the reviewed starter configuration. Primary roles are research tags, not permanent silos or commercial-relationship evidence. Full role histories can contain multiple primary/secondary exposures with independent effective dates. Setup-wide learning spans categories; role and ticker layers borrow only from matured prior outcomes.

## Formula and replay rules

- Breakouts require compression of the preceding 20-session range relative to ATR20, a close above that range, relative-volume expansion and positive 50-session relative strength.
- Pullbacks require a structural uptrend, an exhaustion dip near EMA20, a held short-term floor and a calm confirmed reversal.
- The researcher tests 2, 3, 5, 10, 20, 40, 60, 120 and 252 sessions for every setup/role/ticker. No role or stock receives a predetermined hold time.
- Horizon learning uses expanding walk-forward observations whose outcomes matured by the simulated close. Setup → role → ticker means use hierarchical shrinkage with `k=2`.
- Eligibility requires expected net return strictly above 0.25%, profit factor above 1.0 and an empirical curved grade of at least 80. A high grade cannot override either absolute profitability requirement.
- Signals form at close `t` and enter at open `t+1`. The selected horizon is the first momentum checkpoint, not a mandatory exit. Healthy momentum can extend the trade under a ratcheting ATR14 trail measured from the activation session; otherwise the position exits at the next open.
- Initial and trailing stops fill at the actual open after a gap through the stop, or at the stop after an intraday touch. Slippage is 0.05% per side with zero commissions.
- The canonical curve equally weights all fully marked concurrently open hypothetical trades. Trades with missing held-session bars remain in the holdings audit but are excluded from canonical P&L and metrics.
- Event catalysts are optional overlays, never prerequisites for technical trades. No event link is marked verified in this run; unverified relationships cannot generate catalyst trades.

## Commands

```bash
# Authentic dry run and targeted-stock list
bun run sports:continuous -- --targets-out data/sports/intraday-targets-v1.json

# Append the same deterministic snapshots; exact retries change nothing
bun run sports:continuous -- --targets-out data/sports/intraday-targets-v1.json --write --budget-bytes 500000000

# Pull only selected holdings for the complete rolling windows
bun run sports:intraday -- --backfill --write --budget-bytes 495000000
```

The replay reads shared bars with pagination. Formula definitions, universe history, triggered evaluations, score components, scores, rankings, holdings, daily P&L and the run audit use separate append-only Sports categories. Non-trigger attrition is aggregated by reason to stay below the free storage cap; the system does not write a large JSON row for every non-triggering stock/session pair.

## Rolling intraday retention

- Five-minute bars: only stocks hypothetically held during the seven-day window; unique `(ticker, bar_time)`; prune timestamps older than seven days.
- Hourly bars: only stocks hypothetically held during the 30-day window; unique `(ticker, bar_time)`; prune timestamps older than 30 days.
- Every batch is upserted and read back with exact OHLCV comparison before the retention function runs. A verification failure leaves expired rows untouched.
- The retention function can delete only the two intraday tables. Permanent `daily_bars` is neither referenced nor modified.
- The GitHub workflow polls during broad UTC coverage for Eastern regular hours. Alpaca's exchange calendar skips holidays and off-hours runs. GitHub scheduling is best-effort, not an execution-grade timing guarantee.

The target file is regenerated from each canonical replay. Later continuous research must refresh it as newly qualified positions open; static historical targets must not be represented as live recommendations.

## Canonical run v1 (saved 2026-12-10, data through 2026-12-08)

Paper-only research result; poor performance, not a recommendation. 153,284 authentic bars, 1,601 sessions, curve from 2021-04-19.

| Measure | Value |
| --- | --- |
| Trades found / fully marked / excluded | 114 / 105 / 9 |
| Net return (gross) | −57.04% (−55.91%) |
| Profit factor | 0.512 |
| Win rate | 13.33% (14 wins, 91 losses) |
| Average win / loss | +25.66% / −7.71% |
| Max drawdown | 63.46% |
| SPY buy-and-hold / max drawdown | +86.86% / 24.51% |
| Average scheduled / actual sessions | 178.9 / 42.1 |
| Peak concurrent trades | 9 |

- All 105 marked trades were volatility breakouts; the pullback setup produced no qualifying trade.
- Exits: 74 initial stop touch, 17 initial stop gap open, 10 checkpoint with unhealthy momentum, 3 extension deteriorated, 1 trailing stop touch.
- Excluded from canonical P&L for missing held-session bars: AEO, MGM and FUBO (one missing bar each) and HIBB, VSTO, SKX, FL, BGFV and WBD (bars end while open). No prices were synthesized.
- Reconciliation: every net return was recomputed independently from entry open, exit price and 0.05% slippage per side (105/105 match); six sample trades were checked against stored daily bars for entry open, session count and first stop breach.
- Saved 5,928 append-only records; a read-only recomputation matched all 5,928 with none missing or changed. Storage verification passed with P&L immutable and shared bars protected.
- Intraday targets are empty: no fully marked trade was held in the 7-day or 30-day window, so no intraday bars were pulled.
- Storage after the save: 494,881,939 bytes. The CLI retry preflight adds a conservative estimate even when a retry would add nothing, so an exact retry is now refused under a 500,000,000-byte budget; use the read-only comparison instead. Little headroom remains for further research writes.

## Sports P&L frontend

The portable static frontend in `public/` displays the saved canonical baseline, not a new replay. `bun scripts/sports-graph-export.ts` performs a trusted read-only export of the run summary, formula and 1,418 P&L points into `public/data/sports-baseline.json`, checks terminal return reconciliation, and includes no credentials, holdings, ticker contributions or raw source evidence. The published frontend can serve the snapshot without any platform-specific runtime or database access. Refresh the export explicitly after a future verified canonical run; it is not a live-data screen.

The chart offers daily ALL, 1Y, 6M, YTD and custom date windows, optional SPY and gross-return comparisons, a separate drawdown view, pointer or keyboard-slider session inspection, and CSV export of the selected original points. All return values remain since inception when zooming; the summary statistics always cover the full baseline. No stock-price overlays, event markers, fabricated intraday history, dollar allocation or trade recommendations are added. Nine unresolved trades remain excluded as in the original saved run. Formula details come from the retained version rather than new assumptions.

No market data, test records, formulas or P&L were deleted or changed. The user clarified that “option 1” meant building this frontend first, not approval of active-universe retention or cleanup.
