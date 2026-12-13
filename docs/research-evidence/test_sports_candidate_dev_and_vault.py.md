# Archived exploratory source: test_sports_candidate_dev_and_vault.py

Captured December 13, 2026. Evidence only, not a production module or a certification of its results. Original temporary paths are preserved. Do not rerun validation-period experiments to tune candidates.

SHA-256: `9b5c59d756504dd7a01ad5e47fb2765ec8ef4d2d34992118593cf1386181b3f1`

```python
import json
import pandas as pd
import numpy as np

# Load candidate trades
with open('/tmp/astr/sports_candidate_trades.json') as f:
    trades = json.load(f)

df = pd.DataFrame(trades)
df['entryDate'] = pd.to_datetime(df['entryDate'])
df['exitDate'] = pd.to_datetime(df['exitDate'])
df['month'] = df['entryDate'].dt.month
df['pnlPct'] = df['netReturn'] * 100

# V1 Baseline for comparison
with open('public/data/sports-trades.json') as f:
    v1_trades = json.load(f)['trades']
v1_df = pd.DataFrame(v1_trades)
v1_df['pnlPct'] = v1_df['pnlPct'].astype(float)
v1_df['exitDate'] = pd.to_datetime(v1_df['exitDate'])

def get_stats(sub, label):
    resolved = sub[sub['exitDate'].notna()]
    if len(resolved) == 0:
        print(f"[{label:30s}] 0 trades")
        return {}
    wins = resolved[resolved['pnlPct'] > 0]
    losses = resolved[resolved['pnlPct'] < 0]
    wr = len(wins) / len(resolved) * 100
    gw = wins['pnlPct'].sum()
    gl = abs(losses['pnlPct'].sum())
    pf = gw / gl if gl > 0 else 999
    net_sum = resolved['pnlPct'].sum()
    avg_win = wins['pnlPct'].mean() if len(wins) > 0 else 0
    avg_loss = losses['pnlPct'].mean() if len(losses) > 0 else 0
    ext = resolved['extended'].sum() if 'extended' in resolved.columns else 0
    print(f"[{label:35s}] Trades={len(resolved):3d} | WinRate={wr:4.1f}% | PF={pf:5.3f} | NetSum={net_sum:+6.1f}% | AvgWin={avg_win:+5.2f}% | AvgLoss={avg_loss:+5.2f}% | Ext={ext}")
    return {'trades': len(resolved), 'win_rate': wr, 'pf': pf, 'net_sum': net_sum, 'avg_win': avg_win, 'avg_loss': avg_loss}

print("="*85)
print("SPORTS RESEARCHER: V1 BASELINE PERFORMANCE")
print("="*85)
v1_dev = v1_df[v1_df['exitDate'] <= '2024-06-28']
v1_vault = v1_df[v1_df['exitDate'] > '2024-06-28']
get_stats(v1_df, "V1 Full History (2020-2026)")
get_stats(v1_dev, "V1 Development (2020-2024)")
get_stats(v1_vault, "V1 Vault (2024-2026)")

print("\n" + "="*85)
print("SPORTS RESEARCHER: V2 CANDIDATE (Pullback in Trend + 3.0x ATR Stop)")
print("="*85)
# Candidate: Pullback in Trend, 3.0x ATR, exclude venues
cand = df[(df['setup'] == 'pullback_in_trend') & (df['role'] != 'venue')].copy()
cand_dev = cand[cand['exitDate'] <= '2024-06-28']
cand_vault = cand[cand['exitDate'] > '2024-06-28']
get_stats(cand, "V2 Candidate Full History")
get_stats(cand_dev, "V2 Candidate Development")
get_stats(cand_vault, "V2 Candidate Vault")

print("\n" + "="*85)
print("SPORTS RESEARCHER: V2B CANDIDATE (Pullback in Trend + Q1/June Seasonality)")
print("="*85)
# Candidate B: Pullbacks during Q1 (Jan-Mar) and June, excluding venues
cand_b = df[(df['setup'] == 'pullback_in_trend') & (df['role'] != 'venue') & (df['month'].isin([1, 2, 3, 6]))].copy()
cand_b_dev = cand_b[cand_b['exitDate'] <= '2024-06-28']
cand_b_vault = cand_b[cand_b['exitDate'] > '2024-06-28']
get_stats(cand_b, "V2B Candidate Full History")
get_stats(cand_b_dev, "V2B Candidate Development")
get_stats(cand_b_vault, "V2B Candidate Vault")


```
