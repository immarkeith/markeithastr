# Archived exploratory source: spike_study.py

Captured December 13, 2026. Evidence only, not a production module or a certification of its results. Original temporary paths are preserved. Do not rerun validation-period experiments to tune candidates.

SHA-256: `99911fbe545f63de2703786fb4575a9acc73302c83ca1e8aec1b4f710f698d0e`

```python
import json, pandas as pd, numpy as np

print("Loading daily bars...")
df = pd.read_csv('/tmp/astr/daily_bars.csv', names=['ticker','date','open','high','low','close','volume'])
df = df.sort_values(['ticker', 'date']).reset_index(drop=True)

# Price lookup by ticker & date
price_lookup = df.set_index(['ticker', 'date'])['close'].to_dict()
sessions_list = sorted(df['date'].unique())
sess_idx = {d: i for i, d in enumerate(sessions_list)}

# Load saved baseline spike trades
with open('public/data/short-term-spike-trades.json') as f:
    raw = json.load(f)

v1_df = pd.DataFrame(raw['rows'], columns=raw['columns'])
print(f"Total saved v1 trades: {len(v1_df):,}")

# Filter to development period entries (up to 2024-06-28)
v1_dev = v1_df[v1_df['buy_date'] <= '2024-06-28'].copy()
print(f"V1 trades entered during Development window: {len(v1_dev):,}")

# DOUBLE-DURATION OBSERVATION TEST (Step 7 & Specialized Requirement):
# Baseline held for ~3 sessions (or extended).
# What happened in the 3 sessions IMMEDIATELY FOLLOWING the exit?
double_duration_results = []
for _, row in v1_dev.iterrows():
    tk = row['ticker']
    exit_d = row['exit_date']
    exit_p = float(row['exit_price'])
    net_ret = float(row['net_return_pct'])
    extended = bool(row['extended'])
    held = int(row['sessions_held'])
    
    if exit_d not in sess_idx:
        continue
    ei = sess_idx[exit_d]
    
    # +3 sessions post-sale (double the standard 3-day window)
    post3_d = sessions_list[ei + 3] if ei + 3 < len(sessions_list) else None
    post3_p = price_lookup.get((tk, post3_d)) if post3_d else None
    
    # +6 sessions post-sale
    post6_d = sessions_list[ei + 6] if ei + 6 < len(sessions_list) else None
    post6_p = price_lookup.get((tk, post6_d)) if post6_d else None
    
    drift3 = (post3_p - exit_p) / exit_p if (post3_p and not np.isnan(post3_p)) else None
    drift6 = (post6_p - exit_p) / exit_p if (post6_p and not np.isnan(post6_p)) else None
    
    if drift3 is not None:
        double_duration_results.append({
            'ticker': tk,
            'buy_date': row['buy_date'],
            'exit_date': exit_d,
            'held': held,
            'extended': extended,
            'net_return': net_ret,
            'drift3': drift3,
            'drift6': drift6 if drift6 is not None else np.nan
        })

dd = pd.DataFrame(double_duration_results)
print(f"\nSuccessfully tracked {len(dd):,} trades post-exit:")

# 1. Overall post-exit drift
print("\n" + "="*70)
print("POST-EXIT DRIFT SUMMARY (Next 3 and 6 sessions after sale)")
print("="*70)
print(f"Mean 3-day post-exit drift across all trades: {dd['drift3'].mean()*100:+.2f}% (Median: {dd['drift3'].median()*100:+.2f}%)")

# 2. Winners vs Losers
win_mask = dd['net_return'] > 0
winners = dd[win_mask]
losers = dd[~win_mask]

print(f"\nWINNING TRADES (N={len(winners):,} | Win Rate = {len(winners)/len(dd)*100:.1f}%):")
print(f"  Mean 3-day post-exit drift: {winners['drift3'].mean()*100:+.2f}%")
print(f"  Mean 6-day post-exit drift: {winners['drift6'].mean()*100:+.2f}%")
print(f"  Gained another +3% or more in next 3 sessions: {(winners['drift3'] >= 0.03).mean()*100:.1f}% of winners")
print(f"  Gained another +5% or more in next 3 sessions: {(winners['drift3'] >= 0.05).mean()*100:.1f}% of winners")
print(f"  Gained another +10% or more in next 3 sessions: {(winners['drift3'] >= 0.10).mean()*100:.1f}% of winners")

# Among winners that were NOT extended (sold at exact 3-day checkpoint)
unext_winners = winners[~winners['extended']]
print(f"\n  Winners exited strictly at 3-day checkpoint without extension (N={len(unext_winners):,}):")
print(f"    Post-exit 3-day drift: Mean = {unext_winners['drift3'].mean()*100:+.2f}%, Median = {unext_winners['drift3'].median()*100:+.2f}%")
print(f"    Premature exits (gained >= +5% in next 3 days): {(unext_winners['drift3'] >= 0.05).mean()*100:.1f}%")

print(f"\nLOSING TRADES (N={len(losers):,}):")
print(f"  Mean 3-day post-exit drift: {losers['drift3'].mean()*100:+.2f}%")
print(f"  Continued falling after stop/exit: {(losers['drift3'] < 0).mean()*100:.1f}% of losing trades")
print(f"  Fell another -5% or more: {(losers['drift3'] <= -0.05).mean()*100:.1f}% of losing trades")
print(f"  Whipsaws (stopped out, then rebounded >= +5% in 3 days): {(losers['drift3'] >= 0.05).mean()*100:.1f}% of losing trades")

```
