# Archived exploratory source: byob_reformed_sim.py

Captured December 13, 2026. Evidence only, not a production module or a certification of its results. Original temporary paths are preserved. Do not rerun validation-period experiments to tune candidates.

SHA-256: `98f9a17e866af619cd7c87832a9fa964c8c87f893229bf97dce8b0c79bb3789a`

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
dev_df = df[df['date'] < '2024-07-01'].copy()

# Benchmark SPY dates
spy_df = pd.read_csv('/tmp/astr/daily_bars.csv', names=['ticker','date','open','high','low','close','volume'])
spy_df = spy_df[spy_df['ticker'] == 'SPY'].copy()
spy_df['date'] = pd.to_datetime(spy_df['date'])
dev_sessions = sorted(spy_df[spy_df['date'] < '2024-07-01']['date'].unique())

print(f"Total development trading sessions: {len(dev_sessions)}")

# Let's test two variants on Dev Data:
# Variant A: Baseline V1 rules as implemented
# Variant B: Bayesian smoothed H (prior = 40% based on initial group expectation: (wins + 2)/(n + 5)*100), 
#            plus stock-specific ATR stops (2.5x for ATR% > 3.8%, 2.0x otherwise)

```
