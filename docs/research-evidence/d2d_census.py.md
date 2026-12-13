# Archived exploratory source: d2d_census.py

Captured December 13, 2026. Evidence only, not a production module or a certification of its results. Original temporary paths are preserved. Do not rerun validation-period experiments to tune candidates.

SHA-256: `ed26894e765c7d4e23eb04785dfbaf96b990e352a6f23731b4793df708d1bb2a`

```python
import pandas as pd
import numpy as np

print("Loading development bars (2020-07-27 to 2024-06-28)...")
df = pd.read_csv('/tmp/astr/daily_bars.csv', names=['ticker','date','open','high','low','close','volume'])
df = df.sort_values(['ticker', 'date']).reset_index(drop=True)

# Split development vs validation vault
dev_mask = (df['date'] >= '2020-07-27') & (df['date'] <= '2024-06-28')
dev = df[dev_mask].copy()

# Basic sanity filters
dev = dev[dev['open'] >= 3.0]
dev = dev[dev['volume'] >= 50_000]

# Calculate same-day open-to-close return
dev['oc_ret'] = (dev['close'] - dev['open']) / dev['open']
dev['hl_range'] = (dev['high'] - dev['low']) / dev['open']

# Prior bar features by ticker
dev['prev_close'] = dev.groupby('ticker')['close'].shift(1)
dev['prev_volume'] = dev.groupby('ticker')['volume'].shift(1)
dev['avg_vol20'] = dev.groupby('ticker')['volume'].transform(lambda x: x.shift(1).rolling(20).mean())
dev['ret1'] = (dev['prev_close'] - dev.groupby('ticker')['close'].shift(2)) / dev.groupby('ticker')['close'].shift(2)
dev['ret3'] = (dev['prev_close'] - dev.groupby('ticker')['close'].shift(4)) / dev.groupby('ticker')['close'].shift(4)
dev['ret5'] = (dev['prev_close'] - dev.groupby('ticker')['close'].shift(6)) / dev.groupby('ticker')['close'].shift(6)
dev['ret20'] = (dev['prev_close'] - dev.groupby('ticker')['close'].shift(21)) / dev.groupby('ticker')['close'].shift(21)

dev['gap'] = (dev['open'] - dev['prev_close']) / dev['prev_close']
dev['rvol_prev'] = dev['prev_volume'] / dev['avg_vol20']

# Filter valid rows
valid = dev.dropna(subset=['prev_close', 'avg_vol20', 'ret1', 'ret5', 'gap']).copy()
valid = valid[valid['avg_vol20'] >= 100_000]

print(f"Total valid dev sessions evaluated: {len(valid):,} bars across {valid['ticker'].nunique()} tickers.")

# STEP 1: HISTORICAL OPPORTUNITY CENSUS
print("\n" + "="*70)
print("STEP 1: HISTORICAL OPPORTUNITY CENSUS (Dev Period: 2020-07 to 2024-06)")
print("="*70)
for thresh in [0.03, 0.04, 0.05, 0.07, 0.10]:
    winners = valid[valid['oc_ret'] >= thresh]
    pct = len(winners) / len(valid) * 100
    avg_gain = winners['oc_ret'].mean() * 100
    print(f"Open->Close >= +{thresh*100:.1f}%: {len(winners):,} opportunities ({pct:.2f}% of all bars) | Avg Gain: +{avg_gain:.2f}%")

# STEP 2 & 5: INVESTIGATE V1 FAILURE (THE GAP FADE PHENOMENON)
print("\n" + "="*70)
print("STEP 2 & 5: WHY V1 FAILED — OPENING GAP VS SAME-DAY CLOSE RETURN")
print("="*70)
# Group by opening gap buckets
gap_bins = [-0.10, -0.05, -0.02, -0.005, 0.005, 0.02, 0.04, 0.06, 0.08, 0.15]
valid['gap_bin'] = pd.cut(valid['gap'], gap_bins)
grouped = valid.groupby('gap_bin', observed=False)['oc_ret'].agg(['count', 'mean', lambda x: (x > 0).mean()]).rename(columns={'<lambda_0>': 'win_rate'})
grouped['mean'] = grouped['mean'] * 100
grouped['win_rate'] = grouped['win_rate'] * 100
print(grouped.to_string())

# STEP 3 & 4: CONTINUATION VS REVERSAL PRECURSORS FOR TOP GAINERS
print("\n" + "="*70)
print("PRECURSORS OF TOP SAME-DAY GAINERS (Open->Close >= +4.0%)")
print("="*70)
top4 = valid[valid['oc_ret'] >= 0.04]
normal = valid[valid['oc_ret'] < 0.04]

print(f"Metric                       Top 4% Gainers (N={len(top4):,})     Normal Bars (N={len(normal):,})")
print(f"Avg Opening Gap              {top4['gap'].mean()*100:+.2f}%                    {normal['gap'].mean()*100:+.2f}%")
print(f"Median Opening Gap           {top4['gap'].median()*100:+.2f}%                    {normal['gap'].median()*100:+.2f}%")
print(f"Negative Gap Rate            {(top4['gap'] < -0.005).mean()*100:.1f}%                      {(normal['gap'] < -0.005).mean()*100:.1f}%")
print(f"Prior Day Return (ret1)      {top4['ret1'].mean()*100:+.2f}%                    {normal['ret1'].mean()*100:+.2f}%")
print(f"Prior 3-Day Return (ret3)    {top4['ret3'].mean()*100:+.2f}%                    {normal['ret3'].mean()*100:+.2f}%")
print(f"Prior 5-Day Return (ret5)    {top4['ret5'].mean()*100:+.2f}%                    {normal['ret5'].mean()*100:+.2f}%")
print(f"Prior 20-Day Return (ret20)  {top4['ret20'].mean()*100:+.2f}%                    {normal['ret20'].mean()*100:+.2f}%")
print(f"Prior Relative Vol (RVOL)    {top4['rvol_prev'].median():.2f}x                       {normal['rvol_prev'].median():.2f}x")

# STOCKS THAT OPEN LOW AND FINISH HIGH
print("\n" + "="*70)
print("STOCKS THAT OPEN LOW AND FINISH HIGH (Oversold Dip / Gap-Down Reversal)")
print("="*70)
# What if stock dips/gaps down slightly (-1% to -4%) after a pullback (ret3 < 0), but prior volume was low?
dip_reversal = valid[(valid['gap'] >= -0.04) & (valid['gap'] <= -0.01) & (valid['ret3'] < -0.03)]
print(f"Modest Dip Reversals: Count = {len(dip_reversal):,} | Mean O->C = {dip_reversal['oc_ret'].mean()*100:+.2f}% | Win Rate = {(dip_reversal['oc_ret'] > 0).mean()*100:.1f}%")

# What if stock is in strong trend (ret20 > +10%), pulls back 1 day (ret1 < 0), and opens flat/slight green (-0.5% to +1.5%)?
trend_pullback = valid[(valid['ret20'] > 0.10) & (valid['ret1'] < -0.01) & (valid['gap'] >= -0.01) & (valid['gap'] <= 0.015)]
print(f"Trend Pullback Bounce: Count = {len(trend_pullback):,} | Mean O->C = {trend_pullback['oc_ret'].mean()*100:+.2f}% | Win Rate = {(trend_pullback['oc_ret'] > 0).mean()*100:.1f}%")

```
