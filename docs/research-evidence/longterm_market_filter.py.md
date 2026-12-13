# Archived exploratory source: longterm_market_filter.py

Captured December 13, 2026. Evidence only, not a production module or a certification of its results. Original temporary paths are preserved. Do not rerun validation-period experiments to tune candidates.

SHA-256: `5496cbb654c6761093244f2bdbd43ae1d4593ace889ffb65101e3f8e1bec2344`

```python
import json
import pandas as pd
import numpy as np

spy_df = pd.read_csv('/tmp/astr/daily_bars.csv', header=None, names=['ticker', 'bar_date', 'open', 'high', 'low', 'close', 'volume'])
spy = spy_df[spy_df['ticker'] == 'SPY'].copy()
spy['bar_date'] = pd.to_datetime(spy['bar_date'])
spy = spy.sort_values('bar_date').reset_index(drop=True)
spy['spy_sma50'] = spy['close'].rolling(50).mean()
spy['spy_sma200'] = spy['close'].rolling(200).mean()
spy['spy_uptrend'] = spy['close'] > spy['spy_sma200']
spy['spy_strong_uptrend'] = (spy['close'] > spy['spy_sma50']) & (spy['spy_sma50'] > spy['spy_sma200'])

with open('public/data/long-term-trades.json', 'r') as f:
    d = json.load(f)

df = pd.DataFrame(d['rows'], columns=d['columns'])
df['net_return_pct'] = df['net_return_pct'].astype(float)
df['buy_date'] = pd.to_datetime(df['buy_date'])
dev_trades = df[df['buy_date'] < '2024-07-01'].copy()

merged = pd.merge(dev_trades, spy[['bar_date', 'spy_uptrend', 'spy_strong_uptrend']], left_on='buy_date', right_on='bar_date', how='left')

for cond_name, subset in [
    ("ALL Dev Trades", merged),
    ("SPY > SMA200 at Entry", merged[merged['spy_uptrend'] == True]),
    ("SPY <= SMA200 at Entry (Bear Market)", merged[merged['spy_uptrend'] == False]),
    ("SPY Strong Uptrend (Close > 50 > 200)", merged[merged['spy_strong_uptrend'] == True])
]:
    n = len(subset)
    w = subset[subset['net_return_pct'] > 0]
    l = subset[subset['net_return_pct'] <= 0]
    gains = w['net_return_pct'].sum()
    losses = abs(l['net_return_pct'].sum())
    pf = gains / losses if losses > 0 else 99.0
    print(f"{cond_name:38s}: Trades={n:3d}, WinRate={len(w)/n*100:4.1f}%, AvgRet={subset['net_return_pct'].mean():+5.2f}%, PF={pf:5.3f}, NetSum={subset['net_return_pct'].sum():+6.1f}%")

```
