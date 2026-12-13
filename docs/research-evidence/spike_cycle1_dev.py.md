# Archived exploratory source: spike_cycle1_dev.py

Captured December 13, 2026. Evidence only, not a production module or a certification of its results. Original temporary paths are preserved. Do not rerun validation-period experiments to tune candidates.

SHA-256: `369bc3dc8097affcc04988d570060c6488b03c2b42f2cb6bf813583a8807136e`

```python
import pandas as pd
import numpy as np

df = pd.read_csv('/tmp/astr/daily_bars.csv', names=['ticker','date','open','high','low','close','volume'])
df = df.sort_values(['ticker', 'date']).reset_index(drop=True)

dev = df[(df['date'] >= '2020-07-27') & (df['date'] <= '2024-06-28')].copy()
dev = dev[dev['open'] >= 5.0]

dev['prev_c'] = dev.groupby('ticker')['close'].shift(1)
dev['sma50'] = dev.groupby('ticker')['close'].transform(lambda x: x.shift(1).rolling(50).mean())
dev['sma200'] = dev.groupby('ticker')['close'].transform(lambda x: x.shift(1).rolling(200).mean())
dev['avg_vol20'] = dev.groupby('ticker')['volume'].transform(lambda x: x.shift(1).rolling(20).mean())
dev['fwd_close_3'] = dev.groupby('ticker')['close'].shift(-3)
dev['fwd_close_5'] = dev.groupby('ticker')['close'].shift(-5)

def calc_rsi(series, period=14):
    delta = series.diff()
    gain = (delta.where(delta > 0, 0)).rolling(period).mean()
    loss = (-delta.where(delta < 0, 0)).rolling(period).mean()
    rs = gain / (loss + 1e-9)
    return 100 - (100 / (1 + rs))

dev['rsi14'] = dev.groupby('ticker')['close'].transform(lambda s: calc_rsi(s.shift(1)))
dev['ret20'] = (dev['prev_c'] - dev.groupby('ticker')['close'].shift(21)) / dev.groupby('ticker')['close'].shift(21)
dev['rvol_prev'] = dev.groupby('ticker')['volume'].shift(1) / dev['avg_vol20']

dev = dev.dropna(subset=['prev_c', 'sma200', 'avg_vol20', 'rsi14', 'ret20', 'fwd_close_3']).copy()
dev = dev[dev['avg_vol20'] >= 100_000]

slip = 0.0005
dev['net_3d'] = (dev['fwd_close_3'] * (1 - slip)) / (dev['open'] * (1 + slip)) - 1
dev['net_5d'] = (dev['fwd_close_5'] * (1 - slip)) / (dev['open'] * (1 + slip)) - 1

print("--- SHORT-TERM SPIKE: REGIME & PRECURSOR COMPARISON (Dev Data) ---")

# Setup 1: Breakout inside Strong Stage 2 Uptrend (Close > SMA50 > SMA200, Ret20 > 10%, RVOL > 1.5)
s1 = dev[(dev['prev_c'] > dev['sma50']) & (dev['sma50'] > dev['sma200']) & (dev['ret20'] > 0.10) & (dev['rvol_prev'] > 1.5)]
pf1 = s1[s1['net_3d'] > 0]['net_3d'].sum() / abs(s1[s1['net_3d'] < 0]['net_3d'].sum())
print(f"1. Stage-2 Breakout Spike (Close > SMA50 > SMA200):")
print(f"   Trades: {len(s1):,} | Win Rate: {(s1['net_3d'] > 0).mean()*100:.1f}% | Avg Net: {s1['net_3d'].mean()*100:+.2f}% | 3d Net PF: {pf1:.3f}")

# Setup 2: Oversold Recovery Spike (RSI14 < 30, Ret20 < -15%, RVOL > 1.5 volume surge off the bottom)
s2 = dev[(dev['rsi14'] < 30) & (dev['ret20'] < -0.15) & (dev['rvol_prev'] > 1.5)]
pf2 = s2[s2['net_3d'] > 0]['net_3d'].sum() / abs(s2[s2['net_3d'] < 0]['net_3d'].sum())
print(f"2. Oversold Capitulation Spike (RSI < 30, Volume capitulation surge):")
print(f"   Trades: {len(s2):,} | Win Rate: {(s2['net_3d'] > 0).mean()*100:.1f}% | Avg Net: {s2['net_3d'].mean()*100:+.2f}% | 3d Net PF: {pf2:.3f}")

# Setup 3: Spikes in Weak / Downtrending Stocks (Close < SMA50 < SMA200)
s3 = dev[(dev['prev_c'] < dev['sma50']) & (dev['sma50'] < dev['sma200']) & (dev['rvol_prev'] > 1.5)]
pf3 = s3[s3['net_3d'] > 0]['net_3d'].sum() / abs(s3[s3['net_3d'] < 0]['net_3d'].sum())
print(f"3. Counter-trend Spikes in Stage-4 Downtrend (Close < SMA50 < SMA200):")
print(f"   Trades: {len(s3):,} | Win Rate: {(s3['net_3d'] > 0).mean()*100:.1f}% | Avg Net: {s3['net_3d'].mean()*100:+.2f}% | 3d Net PF: {pf3:.3f}")

```
