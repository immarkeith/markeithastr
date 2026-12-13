# Archived exploratory source: popular_deep_audit.py

Captured December 13, 2026. Evidence only, not a production module or a certification of its results. Original temporary paths are preserved. Do not rerun validation-period experiments to tune candidates.

SHA-256: `2af4e9b3fcc9f49cdf56487b507b4ea2296a976678b262fe99f27263b4ca7c82`

```python
import json
import pandas as pd
import numpy as np

# Load popular trades
with open('public/data/popular-trades.json') as f:
    trades_data = json.load(f)

cols = trades_data['columns']
rows = trades_data['rows']
reasons = trades_data['exitReasons']
df = pd.DataFrame(rows, columns=cols)

df['net_return_pct'] = pd.to_numeric(df['net_return_pct'])
df['sessions_held'] = pd.to_numeric(df['sessions_held'])
df['exit_reason'] = df['exit_reason_index'].apply(lambda idx: reasons[int(idx)] if idx < len(reasons) else f'unknown_{idx}')

# Dev period filter
df_dev = df[df['buy_date'] <= '2024-06-28'].copy()

wins = df_dev[df_dev['net_return_pct'] > 0]
losses = df_dev[df_dev['net_return_pct'] <= 0]
sum_gain = wins['net_return_pct'].sum()
sum_loss = abs(losses['net_return_pct'].sum())
pf = sum_gain / sum_loss if sum_loss > 0 else 99

print("="*80)
print(f"POPULAR V1 BASELINE: DEVELOPMENT PERIOD (2020-07-27 -> 2024-06-28)")
print("="*80)
print(f"Total Dev Trades: {len(df_dev)}")
print(f"Wins: {len(wins)} ({len(wins)/len(df_dev)*100:.1f}%), Losses: {len(losses)} ({len(losses)/len(df_dev)*100:.1f}%)")
print(f"Profit Factor: {pf:.3f}")
print(f"Average Win: {wins['net_return_pct'].mean():+.2f}%, Average Loss: {losses['net_return_pct'].mean():+.2f}%")
print(f"Net Sum of Returns: {df_dev['net_return_pct'].sum():+.1f}% (Mean: {df_dev['net_return_pct'].mean():+.2f}%)")
print(f"Median Sessions Held: {df_dev['sessions_held'].median():.0f} sessions (Mean: {df_dev['sessions_held'].mean():.1f})")

print("\nPERFORMANCE BY EXIT REASON:")
for reason, group in df_dev.groupby('exit_reason'):
    w = group[group['net_return_pct'] > 0]
    l = group[group['net_return_pct'] <= 0]
    sg = w['net_return_pct'].sum()
    sl = abs(l['net_return_pct'].sum())
    r_pf = sg / sl if sl > 0 else 99
    print(f"  {reason:32s}: Count={len(group):4d} ({len(group)/len(df_dev)*100:4.1f}%), WinRate={len(w)/len(group)*100:5.1f}%, AvgRet={group['net_return_pct'].mean():+6.2f}%, PF={r_pf:5.3f}")

print("\nEXTENDED vs NOT EXTENDED:")
for ext, group in df_dev.groupby('extended'):
    w = group[group['net_return_pct'] > 0]
    l = group[group['net_return_pct'] <= 0]
    sg = w['net_return_pct'].sum()
    sl = abs(l['net_return_pct'].sum())
    r_pf = sg / sl if sl > 0 else 99
    print(f"  Extended={str(ext):5s}: Count={len(group):4d}, WinRate={len(w)/len(group)*100:5.1f}%, AvgRet={group['net_return_pct'].mean():+6.2f}%, PF={r_pf:5.3f}, MedSessions={group['sessions_held'].median():.0f}")


```
