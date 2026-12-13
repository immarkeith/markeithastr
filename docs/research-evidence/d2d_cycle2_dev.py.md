# Archived exploratory source: d2d_cycle2_dev.py

Captured December 13, 2026. Evidence only, not a production module or a certification of its results. Original temporary paths are preserved. Do not rerun validation-period experiments to tune candidates.

SHA-256: `5dbe1abb97e0e1c51f65d0016eb9388ee862c39ddf0fa2505032323edae60795`

```python
import pandas as pd
import numpy as np

df = pd.read_csv('/tmp/astr/daily_bars.csv', names=['ticker','date','open','high','low','close','volume'])
df = df.sort_values(['ticker', 'date']).reset_index(drop=True)

dev = df[(df['date'] >= '2020-07-27') & (df['date'] <= '2024-06-28')].copy()
dev = dev[dev['open'] >= 5.0]

dev['prev_c'] = dev.groupby('ticker')['close'].shift(1)
dev['avg_vol20'] = dev.groupby('ticker')['volume'].transform(lambda x: x.shift(1).rolling(20).mean())
dev['ret3'] = (dev['prev_c'] - dev.groupby('ticker')['close'].shift(4)) / dev.groupby('ticker')['close'].shift(4)
dev['gap'] = (dev['open'] - dev['prev_c']) / dev['prev_c']

# ATR14
def calc_atr(df):
    prev_c = df['prev_c']
    tr1 = df['high'] - df['low']
    tr2 = (df['high'] - prev_c).abs()
    tr3 = (df['low'] - prev_c).abs()
    tr = pd.concat([tr1, tr2, tr3], axis=1).max(axis=1)
    return tr.shift(1).rolling(14).mean()

dev['atr14'] = dev.groupby('ticker', group_keys=False).apply(calc_atr)

def calc_rsi(series, period=14):
    delta = series.diff()
    gain = (delta.where(delta > 0, 0)).rolling(period).mean()
    loss = (-delta.where(delta < 0, 0)).rolling(period).mean()
    rs = gain / (loss + 1e-9)
    return 100 - (100 / (1 + rs))

dev['rsi14'] = dev.groupby('ticker')['close'].transform(lambda s: calc_rsi(s.shift(1)))

dev = dev.dropna(subset=['prev_c', 'avg_vol20', 'rsi14', 'ret3', 'gap', 'atr14']).copy()
dev = dev[dev['avg_vol20'] >= 200_000]

# Candidate rules for D2D v2 (Development Calibration):
# 1. 3-day drop <= -4.0%
# 2. RSI14 <= 32
# 3. Opening gap between -6.0% and -1.0% (Opens low)
# 4. ATR ratio: ATR14 / prev_close >= 1.5% (sufficient daily range)
cand = dev[(dev['ret3'] <= -0.04) & (dev['rsi14'] <= 32) & (dev['gap'].between(-0.06, -0.01)) & (dev['atr14'] / dev['prev_c'] >= 0.015)].copy()

# Test exit options:
# Exit A: Plain close with 0.05% slippage each side
slip = 0.0005
cand['net_ret_close'] = (cand['close'] * (1 - slip)) / (cand['open'] * (1 + slip)) - 1

# Exit B: Close, but with 1.5x ATR stop
cand['stop_price'] = cand['open'] - 1.5 * cand['atr14']
cand['stopped'] = cand['low'] <= cand['stop_price']
cand['exit_b'] = np.where(cand['stopped'], cand['stop_price'], cand['close'])
cand['net_ret_stop'] = (cand['exit_b'] * (1 - slip)) / (cand['open'] * (1 + slip)) - 1

print(f"Cycle 2 Candidate on Dev Period (N={len(cand):,} trades across 987 sessions):")
print(f"  Exit at Close (No stop):")
print(f"    Win Rate: {(cand['net_ret_close'] > 0).mean()*100:.1f}%")
print(f"    Average Net: {cand['net_ret_close'].mean()*100:+.3f}%")
pos = cand[cand['net_ret_close'] > 0]['net_ret_close'].sum()
neg = abs(cand[cand['net_ret_close'] < 0]['net_ret_close'].sum())
print(f"    Net Profit Factor: {pos/neg:.3f}")

print(f"  Exit with 1.5x ATR Intraday Stop:")
print(f"    Stopped out rate: {cand['stopped'].mean()*100:.1f}%")
print(f"    Win Rate: {(cand['net_ret_stop'] > 0).mean()*100:.1f}%")
print(f"    Average Net: {cand['net_ret_stop'].mean()*100:+.3f}%")
pos_s = cand[cand['net_ret_stop'] > 0]['net_ret_stop'].sum()
neg_s = abs(cand[cand['net_ret_stop'] < 0]['net_ret_stop'].sum())
print(f"    Net Profit Factor: {pos_s/neg_s:.3f}")

```
