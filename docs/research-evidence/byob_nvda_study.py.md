# Archived exploratory source: byob_nvda_study.py

Captured December 13, 2026. Evidence only, not a production module or a certification of its results. Original temporary paths are preserved. Do not rerun validation-period experiments to tune candidates.

SHA-256: `8f78757b97455e76871222ba94a81a00ead7919a9d071ed16c27db79ecfd8704`

```python
import pandas as pd
import numpy as np

df = pd.read_csv('/tmp/astr/daily_bars.csv', names=['ticker','date','open','high','low','close','volume'])
nvda = df[df['ticker'] == 'NVDA'].copy()
nvda['date'] = pd.to_datetime(nvda['date'])
nvda = nvda.sort_values('date').reset_index(drop=True)
dev_nvda = nvda[nvda['date'] < '2024-07-01'].copy()

# Compute V1 indicators on NVDA
c = dev_nvda['close'].values
o = dev_nvda['open'].values
h = dev_nvda['high'].values
l = dev_nvda['low'].values
v = dev_nvda['volume'].values

sma20 = pd.Series(c).rolling(20).mean().values
sma50 = pd.Series(c).rolling(50).mean().values
avgVol = pd.Series(v).rolling(20).mean().values
hi20 = pd.Series(h).rolling(20).max().values
lo20 = pd.Series(l).rolling(20).min().values
ret20 = pd.Series(c).pct_change(20).values

# ATR14
tr = np.maximum(h[1:] - l[1:], np.maximum(np.abs(h[1:] - c[:-1]), np.abs(l[1:] - c[:-1])))
atr14 = np.zeros(len(c))
atr14[:14] = np.nan
atr14[14:] = pd.Series(tr).rolling(14).mean().values[13:]

# Count how many sessions NVDA was in uptrend
uptrend = (c > sma20) & (sma20 > sma50)
print(f"Total dev sessions for NVDA: {len(dev_nvda)}")
print(f"Sessions in uptrend (close > sma20 > sma50): {np.sum(uptrend)} ({np.sum(uptrend)/len(dev_nvda)*100:.1f}%)")

# Breakout or bounce
breakout = c >= hi20 * 0.98
bounce = (l <= sma20 * 1.02) & (c > o)
setup = breakout | bounce
print(f"Sessions matching setup (breakout or bounce): {np.sum(uptrend & setup)}")

# Scores on setup days
scores = []
rejected_reasons = {'uptrend_fail': 0, 'setup_fail': 0, 'score_fail': 0, 'qualify': 0}

for i in range(50, len(dev_nvda)):
    if not (c[i] > sma20[i] and sma20[i] > sma50[i]):
        rejected_reasons['uptrend_fail'] += 1
        continue
    bo = c[i] >= hi20[i] * 0.98
    bn = (l[i] <= sma20[i] * 1.02) and (c[i] > o[i])
    if not (bo or bn):
        rejected_reasons['setup_fail'] += 1
        continue
    
    # Calculate factors
    T = 0.5 * np.clip((ret20[i] / 0.15) * 100, 0, 100) + 0.5 * np.clip(((c[i] - lo20[i]) / max(hi20[i] - lo20[i], 1e-4)) * 100, 0, 100)
    range_pos = (c[i] - l[i]) / max(h[i] - l[i], 1e-4)
    V = 0.5 * np.clip((v[i] / avgVol[i] / 2) * 100, 0, 100) + 0.5 * range_pos * 100
    R = np.clip(100 - (atr14[i] / c[i] / 0.08) * 50 - max(0, (c[i] - sma20[i]) / atr14[i] - 2) * 25, 0, 100)
    
    # V1 weight without H: (0.15T + 0.10V + 0.10R) / 0.35
    score = (0.15 * T + 0.10 * V + 0.10 * R) / 0.35
    scores.append(score)
    if score >= 60:
        rejected_reasons['qualify'] += 1
    else:
        rejected_reasons['score_fail'] += 1

print(f"Filter breakdown: {rejected_reasons}")
print(f"Average NVDA score when setup met: {np.mean(scores):.2f}")
print(f"Score distribution (percentiles): 25%: {np.percentile(scores, 25):.1f}, 50%: {np.percentile(scores, 50):.1f}, 75%: {np.percentile(scores, 75):.1f}, max: {np.max(scores):.1f}")

```
