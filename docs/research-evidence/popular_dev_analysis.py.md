# Archived exploratory source: popular_dev_analysis.py

Captured December 13, 2026. Evidence only, not a production module or a certification of its results. Original temporary paths are preserved. Do not rerun validation-period experiments to tune candidates.

SHA-256: `b90a2c4981084a0fd377b361a46f8dfa7fa88a679801c145fec40c5964fdca98`

```python
import json
import pandas as pd
import numpy as np

# Load trades from public/data/popular-trades.json
with open('public/data/popular-trades.json') as f:
    trades_data = json.load(f)

cols = trades_data['columns']
rows = trades_data['rows']
df = pd.DataFrame(rows, columns=cols)

# Filter dev trades (bought on or before 2024-06-28)
df_dev = df[df['buy_date'] <= '2024-06-28'].copy()
df_dev['net_return_pct'] = pd.to_numeric(df_dev['net_return_pct'])
df_dev['sessions_held'] = pd.to_numeric(df_dev['sessions_held'])

wins = df_dev[df_dev['net_return_pct'] > 0]
losses = df_dev[df_dev['net_return_pct'] <= 0]
sum_gain = wins['net_return_pct'].sum()
sum_loss = abs(losses['net_return_pct'].sum())
pf = sum_gain / sum_loss if sum_loss > 0 else 99

print("="*80)
print(f"POPULAR V1 BASELINE ON DEV PERIOD (2020-07-27 -> 2024-06-28)")
print("="*80)
print(f"Total Dev Trades: {len(df_dev)}")
print(f"Win Rate: {len(wins)/len(df_dev)*100:.1f}% ({len(wins)} wins, {len(losses)} losses)")
print(f"Profit Factor: {pf:.3f}")
print(f"Average Win: {wins['net_return_pct'].mean():+.2f}% | Average Loss: {losses['net_return_pct'].mean():+.2f}%")
print(f"Median Win: {wins['net_return_pct'].median():+.2f}% | Median Loss: {losses['net_return_pct'].median():+.2f}%")
print(f"Mean Net Return per Trade: {df_dev['net_return_pct'].mean():+.2f}%")
print(f"Median Sessions Held: {df_dev['sessions_held'].median():.0f} sessions (Mean: {df_dev['sessions_held'].mean():.1f})")

print("\nEXIT REASONS IN V1 DEV TRADES:")
print(df_dev['exit_reason'].value_counts())

print("\nPERFORMANCE BY EXIT REASON:")
for reason, group in df_dev.groupby('exit_reason'):
    w = group[group['net_return_pct'] > 0]
    l = group[group['net_return_pct'] <= 0]
    sg = w['net_return_pct'].sum()
    sl = abs(l['net_return_pct'].sum())
    r_pf = sg / sl if sl > 0 else 99
    print(f"  {reason:30s}: Count={len(group):4d}, WinRate={len(w)/len(group)*100:5.1f}%, AvgRet={group['net_return_pct'].mean():+6.2f}%, PF={r_pf:5.3f}")


```
