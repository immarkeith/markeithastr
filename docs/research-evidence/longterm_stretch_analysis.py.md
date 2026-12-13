# Archived exploratory source: longterm_stretch_analysis.py

Captured December 13, 2026. Evidence only, not a production module or a certification of its results. Original temporary paths are preserved. Do not rerun validation-period experiments to tune candidates.

SHA-256: `5f8f76445a2628f92d0e390586f2fd5818e1c5b5e16c35d341fa1b3438e1a675`

```python
import json
import pandas as pd
import numpy as np

# Load daily bars
bars = pd.read_csv('/tmp/astr/daily_bars.csv', header=None, names=['ticker', 'bar_date', 'open', 'high', 'low', 'close', 'volume'])
bars['bar_date'] = pd.to_datetime(bars['bar_date'])

with open('public/data/long-term-trades.json', 'r') as f:
    d = json.load(f)

df = pd.DataFrame(d['rows'], columns=d['columns'])
df['net_return_pct'] = df['net_return_pct'].astype(float)
df['buy_date'] = pd.to_datetime(df['buy_date'])
dev_trades = df[df['buy_date'] < '2024-07-01'].copy()

# For each trade, inspect the stock's bar on buy_date (or signal date = prior session)
# Let's compute SMA50 and distance from SMA50 on prior bar
results = []
for idx, row in dev_trades.iterrows():
    t = row['ticker']
    b_date = row['buy_date']
    t_bars = bars[bars['ticker'] == t].sort_values('bar_date').reset_index(drop=True)
    signal_idx = t_bars[t_bars['bar_date'] < b_date].index
    if len(signal_idx) < 50:
        continue
    si = signal_idx[-1]
    sub = t_bars.iloc[:si+1]
    c = sub['close'].iloc[-1]
    sma50 = sub['close'].iloc[-50:].mean()
    sma20 = sub['close'].iloc[-20:].mean()
    dist50 = (c - sma50) / sma50 * 100
    dist20 = (c - sma20) / sma20 * 100
    
    # RSI14
    deltas = sub['close'].diff().dropna()
    up = deltas.clip(lower=0).iloc[-14:].mean()
    down = -deltas.clip(upper=0).iloc[-14:].mean()
    rs = up / down if down > 0 else 999.0
    rsi = 100 - (100 / (1 + rs))
    
    results.append({
        'ticker': t,
        'buy_date': b_date,
        'ret': row['net_return_pct'],
        'win': row['net_return_pct'] > 0,
        'dist50': dist50,
        'dist20': dist20,
        'rsi': rsi,
        'sessions': row['sessions_held']
    })

res_df = pd.DataFrame(results)
print("="*80)
print(f"STRETCH & EXHAUSTION ANALYSIS ACROSS {len(res_df)} TRADES:")
print("="*80)

w = res_df[res_df['win']]
l = res_df[~res_df['win']]

print(f"Median Dist from SMA50 at Entry:  Winners={w['dist50'].median():.1f}%, Losers={l['dist50'].median():.1f}%")
print(f"Median Dist from SMA20 at Entry:  Winners={w['dist20'].median():.1f}%, Losers={l['dist20'].median():.1f}%")
print(f"Median RSI14 at Entry:            Winners={w['rsi'].median():.1f}, Losers={l['rsi'].median():.1f}")

print("\n" + "="*80)
print("PERFORMANCE BY DISTANCE ABOVE SMA50 AT ENTRY:")
print("="*80)
for bin_name, subset in [
    ("Consolidated: Dist50 <= 5%", res_df[res_df['dist50'] <= 5]),
    ("Moderate: 5% < Dist50 <= 12%", res_df[(res_df['dist50'] > 5) & (res_df['dist50'] <= 12)]),
    ("Extended: 12% < Dist50 <= 20%", res_df[(res_df['dist50'] > 12) & (res_df['dist50'] <= 20)]),
    ("Extreme Overextended: Dist50 > 20%", res_df[res_df['dist50'] > 20]),
]:
    n = len(subset)
    if n == 0: continue
    w_sub = subset[subset['win']]
    l_sub = subset[~subset['win']]
    gains = w_sub['ret'].sum()
    losses = abs(l_sub['ret'].sum())
    pf = gains / losses if losses > 0 else 99.0
    print(f"{bin_name:38s}: Trades={n:3d}, WinRate={len(w_sub)/n*100:4.1f}%, AvgRet={subset['ret'].mean():+5.2f}%, PF={pf:5.3f}, NetSum={subset['ret'].sum():+6.1f}%")

```
