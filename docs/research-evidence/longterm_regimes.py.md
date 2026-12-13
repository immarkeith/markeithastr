# Archived exploratory source: longterm_regimes.py

Captured December 13, 2026. Evidence only, not a production module or a certification of its results. Original temporary paths are preserved. Do not rerun validation-period experiments to tune candidates.

SHA-256: `579869eaf1d6937882e54cacbb6571264befa26eada1af6feda7569464520031`

```python
import json
import pandas as pd
import numpy as np

with open('public/data/long-term-trades.json', 'r') as f:
    d = json.load(f)

cols = d['columns']
rows = d['rows']
df = pd.DataFrame(rows, columns=cols)
df['net_return_pct'] = df['net_return_pct'].astype(float)
df['sessions_held'] = df['sessions_held'].astype(int)
df['buy_date'] = pd.to_datetime(df['buy_date'])
dev_trades = df[df['buy_date'] < '2024-07-01'].copy()
dev_trades['year'] = dev_trades['buy_date'].dt.year

year_summary = dev_trades.groupby('year').agg(
    trades=('net_return_pct', 'count'),
    win_rate=('net_return_pct', lambda s: (s > 0).mean() * 100),
    avg_ret=('net_return_pct', 'mean'),
    sum_ret=('net_return_pct', 'sum'),
    wins_sum=('net_return_pct', lambda s: s[s > 0].sum()),
    losses_sum=('net_return_pct', lambda s: abs(s[s <= 0].sum()))
).reset_index()
year_summary['pf'] = year_summary['wins_sum'] / year_summary['losses_sum']

print(year_summary[['year', 'trades', 'win_rate', 'avg_ret', 'pf', 'sum_ret']].to_string(index=False, formatters={
    'win_rate': '{:.1f}%'.format,
    'avg_ret': '{:+.2f}%'.format,
    'pf': '{:.3f}'.format,
    'sum_ret': '{:+.1f}%'.format
}))

```
