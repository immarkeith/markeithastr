# Archived exploratory source: d2d_cycle1_dev.py

Captured December 13, 2026. Evidence only, not a production module or a certification of its results. Original temporary paths are preserved. Do not rerun validation-period experiments to tune candidates.

SHA-256: `4393b2097521312278f04d64f904531d5f69ab540c3d4cfc589b286194483fdd`

```python
import pandas as pd
import numpy as np

df = pd.read_csv('/tmp/astr/daily_bars.csv', names=['ticker','date','open','high','low','close','volume'])
df = df.sort_values(['ticker', 'date']).reset_index(drop=True)

# Development period only: 2020-07-27 to 2024-06-28
dev = df[(df['date'] >= '2020-07-27') & (df['date'] <= '2024-06-28')].copy()
dev = dev[dev['open'] >= 5.0]

# Indicators
dev['prev_c'] = dev.groupby('ticker')['close'].shift(1)
dev['prev_v'] = dev.groupby('ticker')['volume'].shift(1)
dev['sma20'] = dev.groupby('ticker')['close'].transform(lambda x: x.shift(1).rolling(20).mean())
dev['sma50'] = dev.groupby('ticker')['close'].transform(lambda x: x.shift(1).rolling(50).mean())
dev['avg_vol20'] = dev.groupby('ticker')['volume'].transform(lambda x: x.shift(1).rolling(20).mean())

# Multi-day returns
dev['ret1'] = (dev['prev_c'] - dev.groupby('ticker')['close'].shift(2)) / dev.groupby('ticker')['close'].shift(2)
dev['ret3'] = (dev['prev_c'] - dev.groupby('ticker')['close'].shift(4)) / dev.groupby('ticker')['close'].shift(4)
dev['ret5'] = (dev['prev_c'] - dev.groupby('ticker')['close'].shift(6)) / dev.groupby('ticker')['close'].shift(6)
dev['ret20'] = (dev['prev_c'] - dev.groupby('ticker')['close'].shift(21)) / dev.groupby('ticker')['close'].shift(21)

dev['gap'] = (dev['open'] - dev['prev_c']) / dev['prev_c']

# Simple 14-day RSI
def calc_rsi(series, period=14):
    delta = series.diff()
    gain = (delta.where(delta > 0, 0)).rolling(period).mean()
    loss = (-delta.where(delta < 0, 0)).rolling(period).mean()
    rs = gain / (loss + 1e-9)
    return 100 - (100 / (1 + rs))

dev['rsi14'] = dev.groupby('ticker')['close'].transform(lambda s: calc_rsi(s.shift(1)))

# Drop NAs
dev = dev.dropna(subset=['prev_c', 'sma50', 'avg_vol20', 'rsi14', 'ret3', 'gap']).copy()
dev = dev[dev['avg_vol20'] >= 200_000]

# Slippage: 0.05% entry, 0.05% exit = 0.10% roundtrip
dev['raw_oc'] = (dev['close'] - dev['open']) / dev['open']
dev['net_oc'] = (dev['close'] * 0.9995) / (dev['open'] * 1.0005) - 1

print("--- TESTING HYPOTHESES ON DEV DATA (2020-07 to 2024-06) ---")

# Hypothesis A: Oversold bounce in uptrend (Trend > SMA50, RSI < 35, modest gap down -4% to 0%)
hyp_a = dev[(dev['prev_c'] > dev['sma50']) & (dev['rsi14'] < 35) & (dev['gap'] >= -0.04) & (dev['gap'] <= 0.005)]
wins = hyp_a['net_oc'] > 0
gross_pf = hyp_a[hyp_a['raw_oc'] > 0]['raw_oc'].sum() / abs(hyp_a[hyp_a['raw_oc'] < 0]['raw_oc'].sum())
net_pf = hyp_a[hyp_a['net_oc'] > 0]['net_oc'].sum() / abs(hyp_a[hyp_a['net_oc'] < 0]['net_oc'].sum())
print(f"Hypothesis A (Oversold Pullback in Uptrend):")
print(f"  Trades: {len(hyp_a):,} | Win Rate: {wins.mean()*100:.1f}% | Avg Net: {hyp_a['net_oc'].mean()*100:+.3f}% | Net PF: {net_pf:.3f} | Gross PF: {gross_pf:.3f}")

# Hypothesis B: Capitulation Gap-Down Reversal (Gap down -5% to -2%, 3-day drop < -6%, RSI < 30)
hyp_b = dev[(dev['gap'] >= -0.06) & (dev['gap'] <= -0.015) & (dev['ret3'] < -0.06) & (dev['rsi14'] < 30)]
wins = hyp_b['net_oc'] > 0
gross_pf = hyp_b[hyp_b['raw_oc'] > 0]['raw_oc'].sum() / abs(hyp_b[hyp_b['raw_oc'] < 0]['raw_oc'].sum())
net_pf = hyp_b[hyp_b['net_oc'] > 0]['net_oc'].sum() / abs(hyp_b[hyp_b['net_oc'] < 0]['net_oc'].sum())
print(f"Hypothesis B (Capitulation Gap-Down Reversal):")
print(f"  Trades: {len(hyp_b):,} | Win Rate: {wins.mean()*100:.1f}% | Avg Net: {hyp_b['net_oc'].mean()*100:+.3f}% | Net PF: {net_pf:.3f} | Gross PF: {gross_pf:.3f}")

# Hypothesis C: Strong Leader Tight Opening Range (Ret20 > 15%, Ret1 between -1% and +1%, Gap between -0.5% and +1%)
hyp_c = dev[(dev['ret20'] > 0.15) & (dev['ret1'].between(-0.01, 0.01)) & (dev['gap'].between(-0.005, 0.01))]
wins = hyp_c['net_oc'] > 0
gross_pf = hyp_c[hyp_c['raw_oc'] > 0]['raw_oc'].sum() / abs(hyp_c[hyp_c['raw_oc'] < 0]['raw_oc'].sum())
net_pf = hyp_c[hyp_c['net_oc'] > 0]['net_oc'].sum() / abs(hyp_c[hyp_c['net_oc'] < 0]['net_oc'].sum())
print(f"Hypothesis C (Trend Consolidation Breakout):")
print(f"  Trades: {len(hyp_c):,} | Win Rate: {wins.mean()*100:.1f}% | Avg Net: {hyp_c['net_oc'].mean()*100:+.3f}% | Net PF: {net_pf:.3f} | Gross PF: {gross_pf:.3f}")

# Hypothesis D: Deep Oversold Gap-Down Extreme (Gap -8% to -3%, RSI < 25, Ret5 < -10%)
hyp_d = dev[(dev['gap'].between(-0.08, -0.025)) & (dev['rsi14'] < 25) & (dev['ret5'] < -0.10)]
wins = hyp_d['net_oc'] > 0
gross_pf = hyp_d[hyp_d['raw_oc'] > 0]['raw_oc'].sum() / abs(hyp_d[hyp_d['raw_oc'] < 0]['raw_oc'].sum())
net_pf = hyp_d[hyp_d['net_oc'] > 0]['net_oc'].sum() / abs(hyp_d[hyp_d['net_oc'] < 0]['net_oc'].sum())
print(f"Hypothesis D (Extreme Panic Selling Exhaustion):")
print(f"  Trades: {len(hyp_d):,} | Win Rate: {wins.mean()*100:.1f}% | Avg Net: {hyp_d['net_oc'].mean()*100:+.3f}% | Net PF: {net_pf:.3f} | Gross PF: {gross_pf:.3f}")

```
