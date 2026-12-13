# Archived exploratory source: check_holiday_runup.py

Captured December 13, 2026. Evidence only, not a production module or a certification of its results. Original temporary paths are preserved. Do not rerun validation-period experiments to tune candidates.

SHA-256: `eb53c98061907eb040434b735d7e7abb2efb7440a08ff7b8303e64a1edbee18f`

```python
import json
import pandas as pd
import numpy as np

# Load trades from V1
with open('public/data/consumer-entertainment-trades.json') as f:
    trades_data = json.load(f)

cols = trades_data['columns']
rows = trades_data['rows']
df = pd.DataFrame(rows, columns=cols)
df['net_return_pct'] = pd.to_numeric(df['net_return_pct'])
df['buy_date'] = pd.to_datetime(df['buy_date'])
df['month'] = df['buy_date'].dt.month

oct_nov = df[df['month'].isin([10, 11])]
dec_jan = df[df['month'].isin([12, 1])]

for label, sub in [
    ("Pre-Holiday Run-up Entries (October - November)", oct_nov),
    ("Holiday / Post-Holiday Entries (December - January)", dec_jan)
]:
    w = sub[sub['net_return_pct'] > 0]
    l = sub[sub['net_return_pct'] <= 0]
    sg = w['net_return_pct'].sum()
    sl = abs(l['net_return_pct'].sum())
    pf = sg / sl if sl > 0 else 99
    win_rate = len(w) / len(sub) * 100
    print(f"{label}:")
    print(f"  Trades: {len(sub)}, Win Rate: {win_rate:.1f}%, Profit Factor: {pf:.3f}, Net Return Sum: {sub['net_return_pct'].sum():+.1f}%, Avg Ret: {sub['net_return_pct'].mean():+.2f}%")

```
