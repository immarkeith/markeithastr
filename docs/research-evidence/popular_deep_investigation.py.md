# Archived exploratory source: popular_deep_investigation.py

Captured December 13, 2026. Evidence only, not a production module or a certification of its results. Original temporary paths are preserved. Do not rerun validation-period experiments to tune candidates.

SHA-256: `4b42402c4c14c91aacd66b6e749b1b2108e91fd3ce0cbc79b7fa9874812c9eb3`

```python
import json
import pandas as pd
import numpy as np

# Load trades
with open('public/data/popular-trades.json') as f:
    trades_data = json.load(f)

cols = trades_data['columns']
rows = trades_data['rows']
reasons = trades_data['exitReasons']
df = pd.DataFrame(rows, columns=cols)

df['net_return_pct'] = pd.to_numeric(df['net_return_pct'])
df['sessions_held'] = pd.to_numeric(df['sessions_held'])
df['entry_price'] = pd.to_numeric(df['entry_price'])
df['exit_price'] = pd.to_numeric(df['exit_price'])
df['exit_reason'] = df['exit_reason_index'].apply(lambda idx: reasons[int(idx)] if idx < len(reasons) else f'unknown_{idx}')
df_dev = df[df['buy_date'] <= '2024-06-28'].copy()

# Load daily bars
print("Loading daily bars...")
bars = pd.read_csv('/tmp/astr/daily_bars.csv', header=None, names=['ticker', 'bar_date', 'open', 'high', 'low', 'close', 'volume'])
bars['bar_date'] = pd.to_datetime(bars['bar_date'])
bars = bars.sort_values(['ticker', 'bar_date']).reset_index(drop=True)

# Build a lookup for quick bar history per ticker
print("Indexing bars...")
ticker_bars = {}
for ticker, group in bars.groupby('ticker'):
    group = group.reset_index(drop=True)
    group['dollar'] = group['close'] * group['volume']
    group['avg_dollar_20'] = group['dollar'].rolling(20).mean().shift(1)
    group['surge'] = group['dollar'] / group['avg_dollar_20']
    group['sma20'] = group['close'].rolling(20).mean()
    group['sma50'] = group['close'].rolling(50).mean()
    group['sma200'] = group['close'].rolling(200).mean()
    group['ret_5d'] = group['close'] / group['close'].shift(5) - 1
    group['ret_10d'] = group['close'] / group['close'].shift(10) - 1
    group['ret_20d'] = group['close'] / group['close'].shift(20) - 1
    group['dist_sma50'] = (group['close'] - group['sma50']) / group['sma50']
    # 20-day high before signal day
    group['high_20d'] = group['high'].rolling(20).max().shift(1)
    group['is_breakout'] = group['close'] >= group['high_20d']
    group['date_str'] = group['bar_date'].dt.strftime('%Y-%m-%d')
    ticker_bars[ticker] = group

# Match each dev trade to signal bar (1 session before buy_date)
# Since entry is buy_date open, signal date is the session immediately before buy_date
sessions = sorted(bars['bar_date'].dt.strftime('%Y-%m-%d').unique())
sess_map = {s: i for i, s in enumerate(sessions)}

matched = []
for idx, row in df_dev.iterrows():
    t = row['ticker']
    bd = row['buy_date']
    if t not in ticker_bars:
        continue
    tb = ticker_bars[t]
    # find buy date session index
    if bd not in sess_map:
        continue
    b_idx = sess_map[bd]
    sig_date = sessions[b_idx - 1]
    
    # get signal bar
    sig_row = tb[tb['date_str'] == sig_date]
    if len(sig_row) == 0:
        continue
    s = sig_row.iloc[0]
    
    # post-exit drift: get prices 5 and 10 sessions after exit_date
    ed = row['exit_date']
    post_ret_5d = np.nan
    post_ret_10d = np.nan
    if ed in sess_map:
        e_idx = sess_map[ed]
        if e_idx + 5 < len(sessions):
            p5_date = sessions[e_idx + 5]
            p5_row = tb[tb['date_str'] == p5_date]
            if len(p5_row) > 0:
                post_ret_5d = (p5_row.iloc[0]['close'] / row['exit_price'] - 1) * 100
        if e_idx + 10 < len(sessions):
            p10_date = sessions[e_idx + 10]
            p10_row = tb[tb['date_str'] == p10_date]
            if len(p10_row) > 0:
                post_ret_10d = (p10_row.iloc[0]['close'] / row['exit_price'] - 1) * 100

    matched.append({
        'ticker': t,
        'buy_date': bd,
        'exit_date': ed,
        'net_return_pct': row['net_return_pct'],
        'sessions_held': row['sessions_held'],
        'exit_reason': row['exit_reason'],
        'extended': row['extended'],
        'surge': s['surge'],
        'ret_5d': s['ret_5d'] * 100 if pd.notnull(s['ret_5d']) else np.nan,
        'ret_10d': s['ret_10d'] * 100 if pd.notnull(s['ret_10d']) else np.nan,
        'ret_20d': s['ret_20d'] * 100 if pd.notnull(s['ret_20d']) else np.nan,
        'dist_sma50': s['dist_sma50'] * 100 if pd.notnull(s['dist_sma50']) else np.nan,
        'is_breakout': s['is_breakout'],
        'post_ret_5d': post_ret_5d,
        'post_ret_10d': post_ret_10d
    })

mdf = pd.DataFrame(matched)
print(f"Matched {len(mdf)} of {len(df_dev)} dev trades with full indicator history.")

print("\n" + "="*80)
print("1. LEAD-LAG & EXHAUSTION ANALYSIS (PRIOR 10-DAY RETURN BEFORE SIGNAL)")
print("="*80)
# Bin prior 10-day return
bins = [-100, 0, 10, 20, 35, 1000]
labels = ['Pre-run <=0% (Base/Reversal)', 'Pre-run 0-10% (Fresh Breakout)', 'Pre-run 10-20% (Extended)', 'Pre-run 20-35% (Hot Hype)', 'Pre-run >35% (Exhaustion/Climax)']
mdf['pre_10d_bin'] = pd.cut(mdf['ret_10d'], bins=bins, labels=labels)

for b, grp in mdf.groupby('pre_10d_bin', observed=False):
    w = grp[grp['net_return_pct'] > 0]
    l = grp[grp['net_return_pct'] <= 0]
    sg = w['net_return_pct'].sum()
    sl = abs(l['net_return_pct'].sum())
    b_pf = sg / sl if sl > 0 else 99
    print(f"  {str(b):35s}: Trades={len(grp):4d}, WinRate={len(w)/len(grp)*100:5.1f}%, AvgRet={grp['net_return_pct'].mean():+6.2f}%, PF={b_pf:5.3f}, NetSum={grp['net_return_pct'].sum():+6.1f}%")

print("\n" + "="*80)
print("2. 20-DAY HIGH BREAKOUT VS EXTENDED CHASE")
print("="*80)
for b, grp in mdf.groupby('is_breakout'):
    w = grp[grp['net_return_pct'] > 0]
    l = grp[grp['net_return_pct'] <= 0]
    sg = w['net_return_pct'].sum()
    sl = abs(l['net_return_pct'].sum())
    b_pf = sg / sl if sl > 0 else 99
    print(f"  New 20d High Breakout={str(b):5s}: Trades={len(grp):4d}, WinRate={len(w)/len(grp)*100:5.1f}%, AvgRet={grp['net_return_pct'].mean():+6.2f}%, PF={b_pf:5.3f}")

print("\n" + "="*80)
print("3. ATTENTION SURGE MAGNITUDE (DOLLAR VOLUME RATIO)")
print("="*80)
surge_bins = [2.5, 3.5, 5.0, 8.0, 1000]
surge_labels = ['Moderate: 2.5x - 3.5x', 'High: 3.5x - 5.0x', 'Extreme: 5.0x - 8.0x', 'Gigantic Climax: > 8.0x']
mdf['surge_bin'] = pd.cut(mdf['surge'], bins=surge_bins, labels=surge_labels)

for b, grp in mdf.groupby('surge_bin', observed=False):
    w = grp[grp['net_return_pct'] > 0]
    l = grp[grp['net_return_pct'] <= 0]
    sg = w['net_return_pct'].sum()
    sl = abs(l['net_return_pct'].sum())
    b_pf = sg / sl if sl > 0 else 99
    print(f"  {str(b):25s}: Trades={len(grp):4d}, WinRate={len(w)/len(grp)*100:5.1f}%, AvgRet={grp['net_return_pct'].mean():+6.2f}%, PF={b_pf:5.3f}, NetSum={grp['net_return_pct'].sum():+6.1f}%")

print("\n" + "="*80)
print("4. POST-EXIT AUDIT: WHAT HAPPENED AFTER 'attention_and_price_faded'?")
print("="*80)
faded = mdf[mdf['exit_reason'] == 'attention_and_price_faded']
valid_p5 = faded['post_ret_5d'].dropna()
valid_p10 = faded['post_ret_10d'].dropna()
print(f"Exits on 'attention_and_price_faded': {len(faded)} trades")
print(f"Median Drift at +5 sessions after exit:  {valid_p5.median():+.2f}% (Mean: {valid_p5.mean():+.2f}%)")
print(f"Median Drift at +10 sessions after exit: {valid_p10.median():+.2f}% (Mean: {valid_p10.mean():+.2f}%)")
print(f"Percentage of faded stocks that rallied >= +5% in next 10 sessions:  {(valid_p10 >= 5).mean()*100:.1f}%")
print(f"Percentage of faded stocks that rallied >= +10% in next 10 sessions: {(valid_p10 >= 10).mean()*100:.1f}%")
print(f"Percentage of faded stocks that fell <= -5% in next 10 sessions:     {(valid_p10 <= -5).mean()*100:.1f}%")


```
