# Sports point-in-time backtest — methodology v1

## Implemented

`src/sports-research/replay.ts` is a deterministic, paper-only replay engine. It accepts no broker client and places no orders. `scripts/sports-replay.ts` verifies every configured event and relationship against the cited history already stored in the private Sports categories before reading shared daily bars.

### Information availability

- Entries occur at the first completed exchange-session open **after** the event's authentic local calendar date. Unknown schedule-announcement times therefore cannot create pre-event trades.
- A relationship must have been announced no later than the event and its event-scoped exposure interval must include the event.
- Parent/ticker evidence and operative event-scope evidence are independent gates. Either `unverified_missing` status blocks qualification but leaves the candidate and its control study saved.
- Only prior studies that have matured before the entry date can teach Version 0. All four controls must be resolved before a reaction enters that learning history.
- Current volume is the previous completed session's volume divided by its preceding 20-session mean. Entry-day volume and future prices are never decision inputs.

### Four controls and attribution

Each event study preserves open-to-open returns for the same horizon:

1. The company's own prior non-event windows (20 in the initial configuration).
2. The broad market (`SPY` in the initial configuration).
3. Contemporaneous industry peers.
4. Up to four matched non-event windows with the same entry weekday.

Missing bars or insufficient windows produce `status: unresolved` and explicit `missing` labels. They never mean that an event, company, or price did not exist. Earnings/unrelated-news confounders remain `unverified_missing`; results are associations, not causal claims.

### Portfolio execution

- Starting mathematical cash is configured as an exact decimal string ($100,000 in v1).
- Every qualifying candidate on a session is selected. Available cash is divided equally; unaffordable qualifiers are logged as `qualified_unexecuted_capital_constraint`.
- Holdings use fractional quantities to six decimal places and exact decimal-string cash/P&L outputs.
- The initial risk exit is entry minus two ATR(14), using only pre-entry bars. A gap through the stop fills at the actual open; an intraday touch fills at the stop. There is no universal fixed-percentage stop.
- The Version 0 horizon exits at that session's open, matching the open-to-open event studies. Trailing momentum invalidation is observed and saved separately, never silently activated.
- Daily combined P&L contains `by_ticker` and `by_event` contributions for the later primary curve and side breakdowns. Flat pre-trading sessions are not stored; if no trade executes, no empty P&L series is fabricated.

All outputs use stable record keys. Appends check the storage budget once per batch; exact retries verify the stored payloads and add nothing. P&L remains immutable and independently deletable categories are unchanged.

## Commands

Validate the real cited history and shared bars without writes:

```sh
bun run sports:replay -- --file data/sports/backtest-v1.json
```

Append the deterministic audit with an explicit byte budget:

```sh
bun run sports:replay -- --file data/sports/backtest-v1.json --write --budget-bytes 500000000
```

Reviewed dynamic-universe additions use a bounded symbol-only backfill, not a scan of the full shared history:

```sh
bun run sports:universe -- --start 2020-07-27 --end 2026-12-01
bun run sports:universe -- --start 2020-07-27 --end 2026-12-01 --write
```

## Verification on December 6, 2026

- Six replay tests hand-reconcile learning, open-to-open P&L, all-qualifier equal allocation, stock/event breakdowns, gap-down execution, finite cash, future-information exclusion, and explicit missing controls.
- The reviewed ten-ticker addition saved **12,648** new authentic daily bars with **zero unresolved gaps**. MODG returned no bars and was not added as a price series.
- Final measured shared baseline: **3,267,628 rows across 2,426 tickers**, through 2026-12-01.
- The real v1 replay read 6,383 bars and evaluated five cited DIS hypotheses across 1,596 sessions. Every control study resolved, but every candidate remained `parent_or_ticker_evidence_unverified_missing`; no signal, holding, or P&L row was created.
- The real audit appended 11 records (five evaluations, five control studies, one run). An exact retry appended zero and verified all 11 unchanged.
- The complete suite passed **63 tests across 13 files**. The final storage report measured **473,033,875 bytes**, leaving **26,966,125 bytes** under the explicit ceiling, with no automatic pruning. The P&L graph remains deferred until authentic qualifying results exist.

## Ticker-identity coverage warnings

`data/sports/history-universe-v4.json` preserves three explicit warnings in the independent universe category:

- MODG returned zero provider bars. This is unresolved original-ticker coverage, not proof of nonexistence.
- CALY returned dates before the cited 2026-01-16 rename. Those pre-rename responses are preserved but excluded from replay pending identity review and are never relabeled as MODG.
- PARA returned dates on/after the cited 2025-08-07 merger. That post-transition interval is preserved but excluded from replay pending identity review and is never spliced into PSKY.

## Next gate

Verify dated parent/ticker ownership and the exact operative event scope, then create a new reviewed methodology/config revision. Do not flip evidence statuses without citations. A real qualifying replay and manual reconciliation of its actual P&L are required before the P&L-only graph.
