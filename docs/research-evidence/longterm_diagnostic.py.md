# Archived exploratory source: longterm_diagnostic.py

Captured December 13, 2026. Evidence only, not a production module or a certification of its results. Original temporary paths are preserved. Do not rerun validation-period experiments to tune candidates.

SHA-256: `f61cae0396df709dbb6f79d7a726bdf96599bc9e7f8261515ba9bdd0baea0bbe`

```python
import json
import pandas as pd
import numpy as np

# Load trades
with open('public/data/long-term-trades.json', 'r') as f:
    d = json.load(f)

cols = d['columns']
rows = d['rows']
reasons = d['exitReasons']
df = pd.DataFrame(rows, columns=cols)
df['net_return_pct'] = df['net_return_pct'].astype(float)
df['sessions_held'] = df['sessions_held'].astype(int)
df['buy_date'] = pd.to_datetime(df['buy_date'])
df['exit_date'] = pd.to_datetime(df['exit_date'])
df['exit_reason_name'] = df['exit_reason_index'].apply(lambda idx: reasons[idx] if idx < len(reasons) else str(idx))

# Split to Dev Period
dev_trades = df[df['buy_date'] < '2024-07-01'].copy()
print("="*80)
print(f"LONG-TERM RESEARCHER (3 MONTH CHECKPOINT) — DEVELOPMENT AUDIT (2020-07 to 2024-06)")
print(f"Total V1 Trades in Dev Window: {len(dev_trades)}")
print("="*80)

n = len(dev_trades)
wins = dev_trades[dev_trades['net_return_pct'] > 0]
losses = dev_trades[dev_trades['net_return_pct'] <= 0]
gains = wins['net_return_pct'].sum()
gross_losses = abs(losses['net_return_pct'].sum())
pf = gains / gross_losses if gross_losses > 0 else 99.0

print(f"Win Rate:           {len(wins)/n*100:.1f}% ({len(wins)} wins / {len(losses)} losses)")
print(f"Profit Factor:      {pf:.3f}")
print(f"Average Return:     {dev_trades['net_return_pct'].mean():+.2f}%")
print(f"Average Win:        {wins['net_return_pct'].mean():+.2f}%")
print(f"Average Loss:       {losses['net_return_pct'].mean():+.2f}%")
print(f"Median Sessions:    {dev_trades['sessions_held'].median():.0f} sessions (Winners: {wins['sessions_held'].median():.0f}d, Losers: {losses['sessions_held'].median():.0f}d)")
print(f"Extended Trades:    {len(dev_trades[dev_trades['extended']])} ({len(dev_trades[dev_trades['extended']])/n*100:.1f}%)")

print("\n" + "="*80)
print("EXIT REASON BREAKDOWN:")
print("="*80)
reason_summary = dev_trades.groupby('exit_reason_name').agg(
    count=('net_return_pct', 'count'),
    mean_ret=('net_return_pct', 'mean'),
    sum_ret=('net_return_pct', 'sum')
).reset_index()
reason_summary['pct_of_trades'] = reason_summary['count'] / n * 100
print(reason_summary.to_string(index=False, formatters={
    'mean_ret': '{:+.2f}%'.format,
    'sum_ret': '{:+.1f}%'.format,
    'pct_of_trades': '{:.1f}%'.format
}))

print("\n" + "="*80)
print("TOP 10 COMPOUNDING WINNERS IN DEV PERIOD:")
print("="*80)
top_winners = wins.sort_values('net_return_pct', ascending=False).head(10)[['ticker', 'buy_date', 'exit_date', 'sessions_held', 'net_return_pct', 'exit_reason_name']]
print(top_winners.to_string(index=False, formatters={'net_return_pct': '{:+.1f}%'.format}))

print("\n" + "="*80)
print("FAILURE ANALYSIS: WHEN DO LOSSES OCCUR?")
print("="*80)
# Check how many trades exited before checkpoint (63 sessions ≈ 3 months)
stopped_early = losses[losses['sessions_held'] < 60]
print(f"Losses stopped out before the 3-month checkpoint: {len(stopped_early)} of {len(losses)} ({len(stopped_early)/len(losses)*100:.1f}%)")
print(f"Median duration of stopped-out trades: {stopped_early['sessions_held'].median():.0f} sessions")
print(f"Average loss on early stops: {stopped_early['net_return_pct'].mean():.2f}%")

```
