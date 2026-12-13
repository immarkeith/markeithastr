# Archived exploratory source: longterm_whipsaw_analysis.py

Captured December 13, 2026. Evidence only, not a production module or a certification of its results. Original temporary paths are preserved. Do not rerun validation-period experiments to tune candidates.

SHA-256: `87447c2f0bab4e1833699f8430184e38e8317f00c493465b57139cb3503a596a`

```python
import json
import pandas as pd
import numpy as np

bars = pd.read_csv('/tmp/astr/daily_bars.csv', header=None, names=['ticker', 'bar_date', 'open', 'high', 'low', 'close', 'volume'])
bars['bar_date'] = pd.to_datetime(bars['bar_date'])

with open('public/data/long-term-trades.json', 'r') as f:
    d = json.load(f)

df = pd.DataFrame(d['rows'], columns=d['columns'])
df['net_return_pct'] = df['net_return_pct'].astype(float)
df['buy_date'] = pd.to_datetime(df['buy_date'])
df['exit_date'] = pd.to_datetime(df['exit_date'])
dev_trades = df[df['buy_date'] < '2024-07-01'].copy()
losers = dev_trades[dev_trades['net_return_pct'] <= 0].copy()

# For each stopped-out loser, check where the stock was 63 sessions (3 months) after buy_date
whipsaws = []
for idx, row in losers.iterrows():
    t = row['ticker']
    b_date = row['buy_date']
    t_bars = bars[bars['ticker'] == t].sort_values('bar_date').reset_index(drop=True)
    post_idx = t_bars[t_bars['bar_date'] >= b_date].index
    if len(post_idx) >= 63:
        b_bar = t_bars.loc[post_idx[0]]
        entry_price = float(row['entry_price'])
        bar63 = t_bars.loc[post_idx[62]]
        c63 = bar63['close']
        ret63 = (c63 - entry_price) / entry_price * 100
        max_high63 = t_bars.loc[post_idx[:63]]['high'].max()
        peak63 = (max_high63 - entry_price) / entry_price * 100
        whipsaws.append({
            'ticker': t,
            'buy_date': b_date,
            'loss_ret': row['net_return_pct'],
            'sessions_held': row['sessions_held'],
            'ret_at_3m': ret63,
            'peak_at_3m': peak63,
            'recovered_positive': ret63 > 0,
            'surged_gt_15': peak63 >= 15.0
        })

w_df = pd.DataFrame(whipsaws)
print("="*80)
print(f"WHIPSAW & PREMATURE EXIT AUDIT ACROSS {len(w_df)} STOPPED-OUT LOSING TRADES:")
print("="*80)
rec = w_df[w_df['recovered_positive']]
surged = w_df[w_df['surged_gt_15']]
print(f"Trades that were stopped out at ~-6.5%, but were POSITIVE at Month 3: {len(rec)} of {len(w_df)} ({len(rec)/len(w_df)*100:.1f}%)")
print(f"Average return at Month 3 for these recovered trades:              {rec['ret_at_3m'].mean():+.2f}%")
print(f"Trades that peaked at >= +15% within 3 months despite early stop:     {len(surged)} of {len(w_df)} ({len(surged)/len(w_df)*100:.1f}%)")

print("\nTop 10 most brutal premature stopouts (where stock exploded upward after hitting stop):")
top_whipsaws = w_df.sort_values('ret_at_3m', ascending=False).head(10)[['ticker', 'buy_date', 'loss_ret', 'sessions_held', 'ret_at_3m', 'peak_at_3m']]
print(top_whipsaws.to_string(index=False, formatters={
    'loss_ret': '{:+.1f}%'.format,
    'ret_at_3m': '{:+.1f}%'.format,
    'peak_at_3m': '{:+.1f}%'.format
}))

```
