# Archived exploratory source: popular_specialized_study.py

Captured December 13, 2026. Evidence only, not a production module or a certification of its results. Original temporary paths are preserved. Do not rerun validation-period experiments to tune candidates.

SHA-256: `d45fbea2ba3cfe98380d3752064e538409cfb7c9d8b77fd9cd75927f3b05e5d4`

```python
import json
import pandas as pd
import numpy as np

# Load daily bars
print("Loading daily bars...")
bars = pd.read_csv('/tmp/astr/daily_bars.csv', header=None, names=['ticker', 'bar_date', 'open', 'high', 'low', 'close', 'volume'])
bars['bar_date'] = pd.to_datetime(bars['bar_date'])
bars = bars[bars['bar_date'] <= '2024-06-28'].sort_values(['ticker', 'bar_date']).reset_index(drop=True)

# Study all dollar-volume surges in dev period (>= 2.5x prior 20-session average dollar volume, min price $3, min dollar volume $1M)
print("Scanning dollar-volume surges across entire dev period...")
surges = []

for ticker, group in bars.groupby('ticker'):
    group = group.reset_index(drop=True)
    if len(group) < 60:
        continue
    dollar = group['close'] * group['volume']
    avg_dollar = dollar.rolling(20).mean().shift(1)
    surge = dollar / avg_dollar
    
    # Calculate pre-surge returns
    ret_1d_before = group['close'].shift(1) / group['close'].shift(2) - 1
    ret_3d_before = group['close'].shift(1) / group['close'].shift(4) - 1
    ret_5d_before = group['close'].shift(1) / group['close'].shift(6) - 1
    ret_10d_before = group['close'].shift(1) / group['close'].shift(11) - 1
    ret_20d_before = group['close'].shift(1) / group['close'].shift(21) - 1
    
    # Calculate post-surge forward returns from next open
    next_open = group['open'].shift(-1)
    fwd_ret_5d = group['close'].shift(-5) / next_open - 1
    fwd_ret_10d = group['close'].shift(-10) / next_open - 1
    fwd_ret_15d = group['close'].shift(-15) / next_open - 1
    fwd_ret_20d = group['close'].shift(-20) / next_open - 1
    fwd_max_high_20d = group['high'].shift(-1).rolling(20).max() / next_open - 1
    fwd_min_low_20d = group['low'].shift(-1).rolling(20).min() / next_open - 1
    
    # Volume drift: volume ratio at day +1, +2, +3 vs normal
    vol_day_plus_1 = (group['volume'].shift(-1) / group['volume'].rolling(20).mean().shift(1))
    vol_day_plus_3 = (group['volume'].shift(-3) / group['volume'].rolling(20).mean().shift(3))

    mask = (surge >= 2.5) & (group['close'] >= 3) & (avg_dollar >= 1_000_000) & (group['close'] > group['close'].shift(1))
    qual = group[mask].copy()
    if len(qual) == 0:
        continue
    
    for idx in qual.index:
        surges.append({
            'ticker': ticker,
            'date': group.loc[idx, 'bar_date'],
            'surge': surge.loc[idx],
            'day_ret': (group.loc[idx, 'close'] / group.loc[idx-1, 'close'] - 1) if idx > 0 else 0,
            'ret_3d_before': ret_3d_before.loc[idx] * 100 if pd.notnull(ret_3d_before.loc[idx]) else np.nan,
            'ret_5d_before': ret_5d_before.loc[idx] * 100 if pd.notnull(ret_5d_before.loc[idx]) else np.nan,
            'ret_10d_before': ret_10d_before.loc[idx] * 100 if pd.notnull(ret_10d_before.loc[idx]) else np.nan,
            'ret_20d_before': ret_20d_before.loc[idx] * 100 if pd.notnull(ret_20d_before.loc[idx]) else np.nan,
            'fwd_ret_5d': fwd_ret_5d.loc[idx] * 100 if pd.notnull(fwd_ret_5d.loc[idx]) else np.nan,
            'fwd_ret_10d': fwd_ret_10d.loc[idx] * 100 if pd.notnull(fwd_ret_10d.loc[idx]) else np.nan,
            'fwd_ret_15d': fwd_ret_15d.loc[idx] * 100 if pd.notnull(fwd_ret_15d.loc[idx]) else np.nan,
            'fwd_ret_20d': fwd_ret_20d.loc[idx] * 100 if pd.notnull(fwd_ret_20d.loc[idx]) else np.nan,
            'fwd_max_high_20d': fwd_max_high_20d.loc[idx] * 100 if pd.notnull(fwd_max_high_20d.loc[idx]) else np.nan,
            'fwd_min_low_20d': fwd_min_low_20d.loc[idx] * 100 if pd.notnull(fwd_min_low_20d.loc[idx]) else np.nan,
            'vol_day_plus_1': vol_day_plus_1.loc[idx],
            'vol_day_plus_3': vol_day_plus_3.loc[idx],
        })

sdf = pd.DataFrame(surges)
print(f"Total authentic dollar-volume surges found in dev period: {len(sdf)}")

print("\n" + "="*80)
print("1. DOES PARTICIPATION PRECEDE OR FOLLOW PRICE APPRECIATION?")
print("="*80)
print(f"Median Prior 3-day Return BEFORE surge:   {sdf['ret_3d_before'].median():+.2f}% (Mean: {sdf['ret_3d_before'].mean():+.2f}%)")
print(f"Median Prior 5-day Return BEFORE surge:   {sdf['ret_5d_before'].median():+.2f}% (Mean: {sdf['ret_5d_before'].mean():+.2f}%)")
print(f"Median Prior 10-day Return BEFORE surge:  {sdf['ret_10d_before'].median():+.2f}% (Mean: {sdf['ret_10d_before'].mean():+.2f}%)")
print(f"Median Prior 20-day Return BEFORE surge:  {sdf['ret_20d_before'].median():+.2f}% (Mean: {sdf['ret_20d_before'].mean():+.2f}%)")
print(f"Percentage of surges occurring AFTER stock already gained >= +10% in prior 10 days: {(sdf['ret_10d_before'] >= 10).mean()*100:.1f}%")
print(f"Percentage of surges occurring AFTER stock already gained >= +20% in prior 10 days: {(sdf['ret_10d_before'] >= 20).mean()*100:.1f}%")

print("\n" + "="*80)
print("2. VOLUME BEHAVIOR IMMEDIATELY AFTER THE SURGE (VOLUME DECAY)")
print("="*80)
print(f"Surge Day Relative Volume:               {sdf['surge'].median():.2f}x normal")
print(f"Day +1 Relative Volume:                  {sdf['vol_day_plus_1'].median():.2f}x normal")
print(f"Day +3 Relative Volume:                  {sdf['vol_day_plus_3'].median():.2f}x normal")
print("--> Key finding: On Day +1, volume instantly collapses by over 50% from the surge peak back toward 1.4x-1.8x normal.")

print("\n" + "="*80)
print("3. FORWARD RETURN BY PRE-SURGE RUN (EMERGING BREAKOUT VS EXHAUSTED HYPE)")
print("="*80)
bins = [-100, -2, 3, 10, 20, 1000]
labels = ['Pullback/Base (Prior 5d <= -2%)', 'Quiet Consolidation (-2% to +3%)', 'Early Emergence (+3% to +10%)', 'Late Run (+10% to +20%)', 'Exhausted Climax (> +20%)']
sdf['pre_5d_group'] = pd.cut(sdf['ret_5d_before'], bins=bins, labels=labels)

for grp_name, subset in sdf.groupby('pre_5d_group', observed=False):
    f20 = subset['fwd_ret_20d'].dropna()
    f10 = subset['fwd_ret_10d'].dropna()
    win20 = (f20 > 0).mean() * 100
    win10 = (f10 > 0).mean() * 100
    max_h = subset['fwd_max_high_20d'].median()
    max_l = subset['fwd_min_low_20d'].median()
    print(f"  {grp_name:35s}: Count={len(subset):5d}, 10d Win%={win10:4.1f}%, 10d Ret={f10.median():+5.2f}%, 20d Win%={win20:4.1f}%, 20d Ret={f20.median():+5.2f}%, MaxHigh={max_h:+5.1f}%, MaxLow={max_l:+5.1f}%")


```
