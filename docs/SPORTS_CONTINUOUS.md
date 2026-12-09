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
bun run sports:continuous -- --targets-out data/sports/intraday-targets-v1.json --write --budget-bytes 495000000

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
