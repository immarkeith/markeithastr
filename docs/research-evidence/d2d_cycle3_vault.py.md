# Archived exploratory source: d2d_cycle3_vault.py

Captured December 13, 2026. Evidence only, not a production module or a certification of its results. Original temporary paths are preserved. Do not rerun validation-period experiments to tune candidates.

SHA-256: `76d470cac8514ee4b1bca6e33a3566dc2e67893109c245ffd982351bfe40c0b3`

```python
import pandas as pd
import numpy as np

df = pd.read_csv('/tmp/astr/daily_bars.csv', names=['ticker','date','open','high','low','close','volume'])
df = df.sort_values(['ticker', 'date']).reset_index(drop=True)

# Full data to calculate indicators properly across the boundary
df = df[df['open'] >= 5.0].copy()
df['prev_c'] = df.groupby('ticker')['close'].shift(1)
df['avg_vol20'] = df.groupby('ticker')['volume'].transform(lambda x: x.shift(1).rolling(20).mean())
df['ret3'] = (df['prev_c'] - df.groupby('ticker')['close'].shift(4)) / df.groupby('ticker')['close'].shift(4)
df['gap'] = (df['open'] - df['prev_c']) / df['prev_c']

def calc_atr(df):
    prev_c = df['prev_c']
    tr1 = df['high'] - df['low']
    tr2 = (df['high'] - prev_c).abs()
    tr3 = (df['low'] - prev_c).abs()
    tr = pd.concat([tr1, tr2, tr3], axis=1).max(axis=1)
    return tr.shift(1).rolling(14).mean()

df['atr14'] = df.groupby('ticker', group_keys=False).apply(calc_atr)

def calc_rsi(series, period=14):
    delta = series.diff()
    gain = (delta.where(delta > 0, 0)).rolling(period).mean()
    loss = (-delta.where(delta < 0, 0)).rolling(period).mean()
    rs = gain / (loss + 1e-9)
    return 100 - (100 / (1 + rs))

df['rsi14'] = df.groupby('ticker')['close'].transform(lambda s: calc_rsi(s.shift(1)))

df = df.dropna(subset=['prev_c', 'avg_vol20', 'rsi14', 'ret3', 'gap', 'atr14']).copy()
df = df[df['avg_vol20'] >= 200_000]

# Split
dev = df[(df['date'] >= '2020-07-27') & (df['date'] <= '2024-06-28')]
vault = df[(df['date'] > '2024-06-28') & (df['date'] <= '2026-12-08')]

slip = 0.0005

def eval_candidate(sub, name):
    cand = sub[(sub['ret3'] <= -0.04) & (sub['rsi14'] <= 32) & (sub['gap'].between(-0.06, -0.01)) & (sub['atr14'] / sub['prev_c'] >= 0.015)].copy()
    cand['stop_price'] = cand['open'] - 1.5 * cand['atr14']
    cand['stopped'] = cand['low'] <= cand['stop_price']
    cand['exit'] = np.where(cand['stopped'], cand['stop_price'], cand['close'])
    cand['net_ret'] = (cand['exit'] * (1 - slip)) / (cand['open'] * (1 + slip)) - 1
    
    pos = cand[cand['net_ret'] > 0]['net_ret'].sum()
    neg = abs(cand[cand['net_ret'] < 0]['net_ret'].sum())
    pf = pos / neg if neg > 0 else float('inf')
    wr = (cand['net_ret'] > 0).mean() * 100
    avg = cand['net_ret'].mean() * 100
    
    # Cumulative return
    cum = (1 + cand['net_ret']).prod() - 1
    
    print(f"=== {name} ===")
    print(f"  Sessions span: {sub['date'].min()} -> {sub['date'].max()}")
    print(f"  Trades: {len(cand):,} (Stopped out: {cand['stopped'].sum()})")
    print(f"  Win Rate: {wr:.2f}%")
    print(f"  Average Net Trade: {avg:+.3f}%")
    print(f"  Profit Factor: {pf:.3f}")
    return cand

dev_trades = eval_candidate(dev, "DEVELOPMENT PERIOD (2020-07 to 2024-06)")
vault_trades = eval_candidate(vault, "UNTOUCHED VALIDATION VAULT (2024-07 to 2026-12)")

```
