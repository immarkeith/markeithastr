# Archived exploratory source: byob_diagnostic.py

Captured December 13, 2026. Evidence only, not a production module or a certification of its results. Original temporary paths are preserved. Do not rerun validation-period experiments to tune candidates.

SHA-256: `ca8180160bfc07d804ca661f208b68bb4e6b98512562ce00517dc45f801824b9`

```python
import json
import pandas as pd
import numpy as np

# Load daily bars
df = pd.read_csv('/tmp/astr/daily_bars.csv', names=['ticker','date','open','high','low','close','volume'])
byob_tickers = ["NVDA", "AMD", "MU", "DELL", "LRCX", "SHOP", "AVGO", "ASML", "ANET", "KLAC", "STX", "LITE", "FTNT", "MRVL", "AMAT"]
df = df[df['ticker'].isin(byob_tickers)].copy()
df['date'] = pd.to_datetime(df['date'])
df = df.sort_values(['ticker', 'date']).reset_index(drop=True)

# Split Development vs Validation
dev_df = df[df['date'] < '2024-07-01'].copy()

# Load saved V1 trades
with open('public/data/byob-trades.json', 'r') as f:
    v1_data = json.load(f)

cols = v1_data['columns']
rows = v1_data['rows']
trades_df = pd.DataFrame(rows, columns=cols)
trades_df['net_return_pct'] = trades_df['net_return_pct'].astype(float)
trades_df['sessions_held'] = trades_df['sessions_held'].astype(int)
trades_df['buy_date'] = pd.to_datetime(trades_df['buy_date'])
trades_df['exit_date'] = pd.to_datetime(trades_df['exit_date'])

# Filter V1 trades to Development period
dev_trades = trades_df[trades_df['buy_date'] < '2024-07-01'].copy()

print("="*80)
print(f"BYOB RESEARCHER (15 TECH/SEMI COMPOUNDERS) — DEVELOPMENT AUDIT (2020-07 to 2024-06)")
print(f"Total V1 Trades in Dev Window: {len(dev_trades)}")
print("="*80)

# Per-stock breakdown
summary = []
for t in byob_tickers:
    st = dev_trades[dev_trades['ticker'] == t]
    n = len(st)
    if n == 0:
        summary.append({
            'ticker': t, 'trades': 0, 'win_rate': 0, 'profit_factor': 0, 
            'avg_net': 0, 'avg_win': 0, 'avg_loss': 0, 'med_hold': 0, 'wins': 0, 'losses': 0
        })
        continue
    wins = st[st['net_return_pct'] > 0]
    losses = st[st['net_return_pct'] <= 0]
    win_rate = len(wins) / n * 100
    gross_gains = wins['net_return_pct'].sum()
    gross_losses = abs(losses['net_return_pct'].sum())
    pf = gross_gains / gross_losses if gross_losses > 0 else (99.0 if gross_gains > 0 else 0.0)
    avg_net = st['net_return_pct'].mean()
    avg_win = wins['net_return_pct'].mean() if len(wins) > 0 else 0
    avg_loss = losses['net_return_pct'].mean() if len(losses) > 0 else 0
    med_hold = st['sessions_held'].median()
    summary.append({
        'ticker': t, 'trades': n, 'win_rate': win_rate, 'profit_factor': pf,
        'avg_net': avg_net, 'avg_win': avg_win, 'avg_loss': avg_loss, 'med_hold': med_hold,
        'wins': len(wins), 'losses': len(losses)
    })

res_df = pd.DataFrame(summary).sort_values('profit_factor', ascending=False)
print(res_df.to_string(index=False, formatters={
    'win_rate': '{:.1f}%'.format,
    'profit_factor': '{:.3f}'.format,
    'avg_net': '{:+.2f}%'.format,
    'avg_win': '{:+.2f}%'.format,
    'avg_loss': '{:+.2f}%'.format,
    'med_hold': '{:.0f}d'.format
}))

print("\n" + "="*80)
print("TOP PERFORMERS vs CHRONIC DRAGS IN V1:")
top_pfs = res_df[res_df['profit_factor'] > 1.2]
drag_pfs = res_df[res_df['profit_factor'] < 1.0]
print(f"Strong Compounders (PF > 1.2): {list(top_pfs['ticker'])}")
print(f"Chronic Drags (PF < 1.0):      {list(drag_pfs['ticker'])}")
print("="*80)

```
