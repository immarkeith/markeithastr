# Archived exploratory source: longterm_candidate_test.py

Captured December 13, 2026. Evidence only, not a production module or a certification of its results. Original temporary paths are preserved. Do not rerun validation-period experiments to tune candidates.

SHA-256: `87fbbf0877ec215bb9654661a420edd1b66cc1b1a327bff6b45c254acaf2007e`

```python
import json
import pandas as pd
import numpy as np

# Load daily bars
bars = pd.read_csv('/tmp/astr/daily_bars.csv', header=None, names=['ticker', 'bar_date', 'open', 'high', 'low', 'close', 'volume'])
bars['bar_date'] = pd.to_datetime(bars['bar_date'])

# Exclude obvious leveraged ETF tickers
LEVERAGED = {'TQQQ', 'SQQQ', 'UPRO', 'SPXU', 'SSO', 'NVDL', 'SOXL', 'SOXS', 'LABU', 'LABD', 'FAS', 'FAZ'}

with open('public/data/long-term-trades.json', 'r') as f:
    d = json.load(f)

df = pd.DataFrame(d['rows'], columns=d['columns'])
df['net_return_pct'] = df['net_return_pct'].astype(float)
df['buy_date'] = pd.to_datetime(df['buy_date'])
dev_trades = df[df['buy_date'] < '2024-07-01'].copy()

# Filter out leveraged ETFs
dev_clean = dev_trades[~dev_trades['ticker'].isin(LEVERAGED)].copy()

# SPY regime
spy = bars[bars['ticker'] == 'SPY'].copy().sort_values('bar_date').reset_index(drop=True)
spy['spy_sma200'] = spy['close'].rolling(200).mean()
spy['spy_uptrend'] = spy['close'] > spy['spy_sma200']

merged = pd.merge(dev_clean, spy[['bar_date', 'spy_uptrend']], left_on='buy_date', right_on='bar_date', how='left')

for name, subset in [
    ("Baseline (All Dev Trades)", dev_trades),
    ("Clean Universe (No 2x/3x Leveraged ETFs)", dev_clean),
    ("Clean + Market Regime (SPY > SMA200)", merged[merged['spy_uptrend'] == True]),
]:
    n = len(subset)
    w = subset[subset['net_return_pct'] > 0]
    l = subset[subset['net_return_pct'] <= 0]
    gains = w['net_return_pct'].sum()
    losses = abs(l['net_return_pct'].sum())
    pf = gains / losses if losses > 0 else 99.0
    print(f"{name:45s}: Trades={n:3d}, WinRate={len(w)/n*100:4.1f}%, AvgRet={subset['net_return_pct'].mean():+5.2f}%, PF={pf:5.3f}, NetSum={subset['net_return_pct'].sum():+6.1f}%")

```
