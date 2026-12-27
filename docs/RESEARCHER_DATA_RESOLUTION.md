# Shared researcher data-resolution policy

Owner direction — December 27, 2026

Applies to every researcher, beginning with All-Market Intraday Profit, and subsequently Sports, Popular, BYOB and Short-Term Spike.

## Research inputs
- Use original 15-minute market data as much as possible wherever available and relevant, including verified historical archives.
- Where finer data is unavailable, use hourly data, then daily data. Preserve the actual resolution and coverage of each observation; never fabricate finer bars from daily prices.
- Daily open/close and other daily OHLCV observations establish longer historical behavior. Hourly and 15-minute observations provide more specific evidence of within-session behavior and entry/exit timing.
- Give finer-resolution evidence greater influence when it supports a more precise inference, especially for intraday entry and exit timing. Weight evidence according to each researcher's objective and horizon; daily history remains valuable for longer-term behavior.
- Actual historical 15-minute coverage must be measured, not assumed to be 90 days or one year. Chart display aggregation is not a research-input retention limit.

## Implementation and validation
- Keep resolution weights configurable and separate from the existing researcher factor weights. No fixed numerical resolution weights are approved yet; calibrate through chronological walk-forward testing on comparable observations.
- Avoid double-counting overlapping bars or treating aggregated versions of the same prices as independent evidence.
- Record missing inputs, source, resolution, coverage and confidence; do not silently assign neutral values or claim precise intraday execution from coarse bars.
- Use only information available at each decision time, including completed bars and matured historical outcomes. Do not use a session's eventual high or close to predict an earlier entry.
- Reuse stored market data and verified archives rather than duplicate provider requests. Do not disrupt collection or recovery.
- Keep existing formulas and results immutable; introduce versioned implementations and validate separately. Paper research only.

## Status
This file records the shared requirements, not an executable implementation. Next step: inventory and review the existing researcher logic, goals, formulas, versions and schedules across the repository with the owner before changing individual engines.
