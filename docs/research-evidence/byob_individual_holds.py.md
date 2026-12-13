# Archived exploratory source: byob_individual_holds.py

Captured December 13, 2026. Evidence only, not a production module or a certification of its results. Original temporary paths are preserved. Do not rerun validation-period experiments to tune candidates.

SHA-256: `17b3c7614e75a131a76a2108b20a3284c398600cff32ead8843693cc5bcfafb3`

```python
import json, pandas as pd, numpy as np
from run_byob_variants import tickers_data, dev_sessions, byob_tickers

# For each stock, analyze forward returns from qualifying setups at horizons:
# 5 sessions (1 week), 10 sessions (2 weeks), 15 sessions (3 weeks), 20 sessions (1 month), 30 sessions (6 weeks), 45 sessions (2 months)

horizons = [5, 10, 15, 20, 25, 30, 45, 60]

stock_opt_holds = []
for t in byob_tickers:
    td = tickers_data[t]
    c, o, h, l, v = td['c'], td['o'], td['h'], td['l'], td['v']
    sma20, sma50, avgVol, hi20, lo20, ret20, a = (
        td['sma20'], td['sma50'], td['avgVol'], td['hi20'], td['lo20'], td['ret20'], td['atr14']
    )
    
    qual_indices = []
    for k in range(50, len(c) - 60):
        if any(np.isnan(x) for x in [sma20[k], sma50[k], avgVol[k], hi20[k], lo20[k], ret20[k], a[k]]):
            continue
        if not (c[k] > sma20[k] and sma20[k] > sma50[k]):
            continue
        breakout = c[k] >= hi20[k] * 0.98
        bounce = (l[k] <= sma20[k] * 1.02) and (c[k] > o[k])
        if not (breakout or bounce):
            continue
        T = 0.5 * np.clip((ret20[k] / 0.15) * 100, 0, 100) + 0.5 * np.clip(((c[k] - lo20[k]) / max(hi20[k] - lo20[k], 1e-4)) * 100, 0, 100)
        V = 0.5 * np.clip((v[k] / avgVol[k] / 2) * 100, 0, 100) + 0.5 * ((c[k] - l[k]) / max(h[k] - l[k], 1e-4)) * 100
        R = np.clip(100 - (a[k] / c[k] / 0.08) * 50 - max(0, (c[k] - sma20[k]) / a[k] - 2) * 25, 0, 100)
        # unweighted factor score
        base_score = (0.15 * T + 0.10 * V + 0.10 * R) / 0.35
        if base_score >= 60:
            qual_indices.append(k)
            
    # Measure forward returns at each horizon
    h_returns = {}
    for H in horizons:
        rets = []
        for k in qual_indices:
            entry = o[k + 1]
            exit_p = c[k + H]
            r = (exit_p / entry - 1) * 100
            rets.append(r)
        if len(rets) > 0:
            h_returns[H] = {
                'mean': np.mean(rets),
                'median': np.median(rets),
                'win_rate': np.mean(np.array(rets) > 0) * 100
            }
            
    best_h = max(h_returns.keys(), key=lambda H: h_returns[H]['mean'])
    stock_opt_holds.append({
        'ticker': t,
        'setups': len(qual_indices),
        'best_horizon': best_h,
        'best_mean': h_returns[best_h]['mean'],
        'best_win_rate': h_returns[best_h]['win_rate'],
        'ret_10d': h_returns[10]['mean'] if 10 in h_returns else 0,
        'ret_20d': h_returns[20]['mean'] if 20 in h_returns else 0,
        'ret_30d': h_returns[30]['mean'] if 30 in h_returns else 0,
    })

print("="*85)
print("INDIVIDUAL STOCK SWEET-SPOT HORIZONS FOR BYOB SETUPS (Dev Data)")
print("="*85)
print(pd.DataFrame(stock_opt_holds).sort_values('best_mean', ascending=False).to_string(index=False, formatters={
    'best_horizon': '{}d'.format,
    'best_mean': '{:+.2f}%'.format,
    'best_win_rate': '{:.1f}%'.format,
    'ret_10d': '{:+.2f}%'.format,
    'ret_20d': '{:+.2f}%'.format,
    'ret_30d': '{:+.2f}%'.format
}))

```
