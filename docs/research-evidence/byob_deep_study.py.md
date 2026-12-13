# Archived exploratory source: byob_deep_study.py

Captured December 13, 2026. Evidence only, not a production module or a certification of its results. Original temporary paths are preserved. Do not rerun validation-period experiments to tune candidates.

SHA-256: `907fad79d49c71687f353dbbfa639000041e26cf9efd2f45dc5f3dbb0c0ee73d`

```python
import pandas as pd
import numpy as np

df = pd.read_csv('/tmp/astr/daily_bars.csv', names=['ticker','date','open','high','low','close','volume'])
byob_tickers = ["NVDA", "AMD", "MU", "DELL", "LRCX", "SHOP", "AVGO", "ASML", "ANET", "KLAC", "STX", "LITE", "FTNT", "MRVL", "AMAT"]
df = df[df['ticker'].isin(byob_tickers)].copy()
df['date'] = pd.to_datetime(df['date'])
df = df.sort_values(['ticker', 'date']).reset_index(drop=True)
dev_df = df[df['date'] < '2024-07-01'].copy()

stock_stats = []
for t in byob_tickers:
    sub = dev_df[dev_df['ticker'] == t].copy().reset_index(drop=True)
    c = sub['close'].values
    h = sub['high'].values
    l = sub['low'].values
    v = sub['volume'].values
    o = sub['open'].values
    
    # ATR %
    tr = np.zeros(len(c))
    tr[1:] = np.maximum(h[1:] - l[1:], np.maximum(np.abs(h[1:] - c[:-1]), np.abs(l[1:] - c[:-1])))
    atr14 = pd.Series(tr).rolling(14).mean().values
    atr_pct = (atr14 / c) * 100
    
    sma20 = pd.Series(c).rolling(20).mean().values
    sma50 = pd.Series(c).rolling(50).mean().values
    uptrend = (c > sma20) & (sma20 > sma50)
    
    buy_hold_return = (c[-1] / c[0] - 1) * 100
    cummax = pd.Series(c).cummax()
    dd = ((pd.Series(c) - cummax) / cummax * 100).min()
    
    stock_stats.append({
        'ticker': t,
        'dev_return': buy_hold_return,
        'max_dd': dd,
        'avg_atr_pct': np.nanmean(atr_pct[20:]),
        'uptrend_pct': np.mean(uptrend[50:]) * 100,
        'start_price': c[0],
        'end_price': c[-1]
    })

stats_df = pd.DataFrame(stock_stats).sort_values('dev_return', ascending=False)
print("="*85)
print("15 BYOB STOCKS — 4-YEAR DEVELOPMENT TRAJECTORY & BEHAVIORAL PROFILE (2020–2024)")
print("="*85)
print(stats_df.to_string(index=False, formatters={
    'dev_return': '{:+.1f}%'.format,
    'max_dd': '{:.1f}%'.format,
    'avg_atr_pct': '{:.2f}%'.format,
    'uptrend_pct': '{:.1f}%'.format,
    'start_price': '${:.2f}'.format,
    'end_price': '${:.2f}'.format
}))

```
