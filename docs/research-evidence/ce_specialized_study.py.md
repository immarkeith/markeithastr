# Archived exploratory source: ce_specialized_study.py

Captured December 13, 2026. Evidence only, not a production module or a certification of its results. Original temporary paths are preserved. Do not rerun validation-period experiments to tune candidates.

SHA-256: `d28ad6a0e3c469a0d63aab60a72d6596fbfb13989da7119478075f183f2d0d59`

```python
import json
import pandas as pd
import numpy as np

# Load daily bars
print("Loading daily bars...")
bars = pd.read_csv('/tmp/astr/daily_bars.csv', header=None, names=['ticker', 'bar_date', 'open', 'high', 'low', 'close', 'volume'])
bars['bar_date'] = pd.to_datetime(bars['bar_date'])
bars = bars[bars['bar_date'] <= '2024-06-28'].sort_values(['ticker', 'bar_date']).reset_index(drop=True)

ce_universe = [
  "AAPL", "AMZN", "ABNB", "BBY", "CCL", "CELH", "CMCSA", "CMG", "CZR", "DECK", "DIS", "DKNG", "EA", "EBAY", "FOX", "FOXA", "FUN", "GIS", "HAS", "KO",
  "LEVI", "LULU", "LVS", "LYV", "MAT", "MGM", "MNST", "NFLX", "NKE", "NWSA", "ONON", "PARA", "PENN", "PEP", "QSR", "RCL", "RL", "ROST", "SBUX", "SKX",
  "SONY", "SPOT", "STZ", "TAP", "TGT", "TJX", "TPR", "TTWO", "UA", "UAA", "ULTA", "VFC", "WBD", "WH", "WMG", "WMT", "WYNN",
]

ce_bars = bars[bars['ticker'].isin(ce_universe)].copy()
print(f"Loaded {len(ce_bars)} bars across {ce_bars['ticker'].nunique()} CE tickers.")

# 1. Seasonality Analysis across months
ce_bars['month'] = ce_bars['bar_date'].dt.month
ce_bars['quarter'] = ce_bars['bar_date'].dt.quarter
ce_bars['year'] = ce_bars['bar_date'].dt.year

# Calculate 5-session, 10-session, and 20-session forward returns
fwd_records = []
for ticker, grp in ce_bars.groupby('ticker'):
    grp = grp.reset_index(drop=True)
    grp['ret_5d'] = (grp['close'].shift(-5) / grp['close'] - 1) * 100
    grp['ret_10d'] = (grp['close'].shift(-10) / grp['close'] - 1) * 100
    grp['ret_20d'] = (grp['close'].shift(-20) / grp['close'] - 1) * 100
    grp['ret_60d'] = (grp['close'].shift(-60) / grp['close'] - 1) * 100
    fwd_records.append(grp)

fwd_df = pd.concat(fwd_records, ignore_index=True)

print("\n" + "="*80)
print("1. SEASONALITY AUDIT ACROSS MONTHS (ALL 57 C&E STOCKS)")
print("="*80)
month_names = {1:'Jan', 2:'Feb', 3:'Mar', 4:'Apr', 5:'May', 6:'Jun', 7:'Jul', 8:'Aug', 9:'Sep', 10:'Oct', 11:'Nov', 12:'Dec'}
monthly_stats = []
for m in range(1, 13):
    m_grp = fwd_df[fwd_df['month'] == m]
    r5 = m_grp['ret_5d'].dropna()
    r20 = m_grp['ret_20d'].dropna()
    monthly_stats.append({
        'Month': month_names[m],
        '5d Win%': (r5 > 0).mean() * 100,
        '5d Avg': r5.mean(),
        '5d Median': r5.median(),
        '20d Win%': (r20 > 0).mean() * 100,
        '20d Avg': r20.mean(),
        '20d Median': r20.median(),
    })

print(pd.DataFrame(monthly_stats).to_string(index=False))

print("\n" + "="*80)
print("2. PRE-HOLIDAY RETAIL RUN-UP (OCTOBER / NOVEMBER vs DECEMBER / JANUARY)")
print("="*80)
oct_nov = fwd_df[fwd_df['month'].isin([10, 11])]
dec_jan = fwd_df[fwd_df['month'].isin([12, 1])]
summer = fwd_df[fwd_df['month'].isin([6, 7])]
fall = fwd_df[fwd_df['month'].isin([8, 9])]

for name, subset in [
    ('Pre-Holiday Accumulation (Oct - Nov)', oct_nov),
    ('Post-Holiday / Winter (Dec - Jan)', dec_jan),
    ('Summer Travel/Entertainment (Jun - Jul)', summer),
    ('Late Summer / Back-to-School (Aug - Sep)', fall)
]:
    r20 = subset['ret_20d'].dropna()
    r5 = subset['ret_5d'].dropna()
    print(f"  {name:42s}: 5d Win={((r5>0).mean()*100):4.1f}%, 5d Avg={r5.mean():+5.2f}%, 20d Win={((r20>0).mean()*100):4.1f}%, 20d Avg={r20.mean():+5.2f}%")

print("\n" + "="*80)
print("3. V1 DEV TRADES BY MONTH")
print("="*80)
with open('public/data/consumer-entertainment-trades.json') as f:
    trades_data = json.load(f)
cols = trades_data['columns']
rows = trades_data['rows']
df_trades = pd.DataFrame(rows, columns=cols)
df_trades['net_return_pct'] = pd.to_numeric(df_trades['net_return_pct'])
df_trades_dev = df_trades[df_trades['buy_date'] <= '2024-06-28'].copy()
df_trades_dev['month'] = pd.to_datetime(df_trades_dev['buy_date']).dt.month

trades_monthly = []
for m in range(1, 13):
    t_grp = df_trades_dev[df_trades_dev['month'] == m]
    if len(t_grp) == 0:
        continue
    w = t_grp[t_grp['net_return_pct'] > 0]
    l = t_grp[t_grp['net_return_pct'] <= 0]
    sg = w['net_return_pct'].sum()
    sl = abs(l['net_return_pct'].sum())
    pf = sg / sl if sl > 0 else 99
    trades_monthly.append({
        'Month': month_names[m],
        'Trades': len(t_grp),
        'WinRate': len(w) / len(t_grp) * 100,
        'AvgReturn': t_grp['net_return_pct'].mean(),
        'PF': pf,
        'NetSum': t_grp['net_return_pct'].sum()
    })
print(pd.DataFrame(trades_monthly).to_string(index=False))


```
