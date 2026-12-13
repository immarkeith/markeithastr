# Archived exploratory source: run_byob_variants.py

Captured December 13, 2026. Evidence only, not a production module or a certification of its results. Original temporary paths are preserved. Do not rerun validation-period experiments to tune candidates.

SHA-256: `72119a96d70b23149a3a733a1bb7cad963d0c4c72a711d2288523bed07cb6e91`

```python
import json
import pandas as pd
import numpy as np

df = pd.read_csv('/tmp/astr/daily_bars.csv', names=['ticker','date','open','high','low','close','volume'])
byob_tickers = ["NVDA", "AMD", "MU", "DELL", "LRCX", "SHOP", "AVGO", "ASML", "ANET", "KLAC", "STX", "LITE", "FTNT", "MRVL", "AMAT"]
df = df[df['ticker'].isin(byob_tickers)].copy()
df['date'] = pd.to_datetime(df['date'])

spy_df = pd.read_csv('/tmp/astr/daily_bars.csv', names=['ticker','date','open','high','low','close','volume'])
spy_df = spy_df[spy_df['ticker'] == 'SPY'].copy()
spy_df['date'] = pd.to_datetime(spy_df['date'])
dev_sessions = sorted(spy_df[spy_df['date'] < '2024-07-01']['date'].dt.strftime('%Y-%m-%d').unique())
session_idx = {d: i for i, d in enumerate(dev_sessions)}

# Precompute indicators per ticker
tickers_data = {}
for t in byob_tickers:
    sub = df[df['ticker'] == t].copy().sort_values('date').reset_index(drop=True)
    sub['date_str'] = sub['date'].dt.strftime('%Y-%m-%d')
    # Filter to dev sessions
    sub = sub[sub['date_str'].isin(session_idx)].copy().reset_index(drop=True)
    
    c = sub['close'].values
    o = sub['open'].values
    h = sub['high'].values
    l = sub['low'].values
    v = sub['volume'].values
    d = sub['date_str'].values
    
    sma20 = pd.Series(c).rolling(20).mean().values
    sma50 = pd.Series(c).rolling(50).mean().values
    avgVol = pd.Series(v).rolling(20).mean().values
    hi20 = pd.Series(h).rolling(20).max().values
    lo20 = pd.Series(l).rolling(20).min().values
    ret20 = pd.Series(c).pct_change(20).values
    
    tr = np.zeros(len(c))
    tr[1:] = np.maximum(h[1:] - l[1:], np.maximum(np.abs(h[1:] - c[:-1]), np.abs(l[1:] - c[:-1])))
    atr14 = pd.Series(tr).rolling(14).mean().values
    
    tickers_data[t] = {
        'dates': d, 'c': c, 'o': o, 'h': h, 'l': l, 'v': v,
        'sma20': sma20, 'sma50': sma50, 'avgVol': avgVol,
        'hi20': hi20, 'lo20': lo20, 'ret20': ret20, 'atr14': atr14,
        'date_to_idx': {dt: i for i, dt in enumerate(d)}
    }

def run_sim(variant_name, use_bayes_h=False, high_beta_stop=False):
    trades = []
    own_hist = {t: {'n': 0, 'wins': 0, 'winSessions': 0} for t in byob_tickers}
    all_hist = {'n': 0, 'wins': 0, 'winSessions': 0}
    open_trades = {} # ticker -> trade dict
    
    slip = 0.0005
    
    for s_i, date in enumerate(dev_sessions):
        # 1. Step existing open trades
        closed_this_step = []
        for t, tr in list(open_trades.items()):
            td = tickers_data[t]
            if date not in td['date_to_idx']:
                continue
            k = td['date_to_idx'][date]
            c = td['c'][k]
            o = td['o'][k]
            h = td['h'][k]
            l = td['l'][k]
            a = td['atr14'][k]
            sma20 = td['sma20'][k]
            
            tr['sessions'] += 1
            entry_price = tr['entry_price']
            stop = tr['stop']
            peak = max(tr['peak'], h)
            tr['peak'] = peak
            
            trail = peak - 1.5 * a if not np.isnan(a) else -999
            
            # Check gap down stop
            if o <= stop:
                exit_price = o
                reason = "tightened_stop_gap_open" if tr['extended'] else "initial_stop_gap_open"
                closed_this_step.append((t, exit_price, reason))
                continue
            # Check touch stop
            if l <= stop:
                exit_price = stop
                reason = "tightened_stop_touch" if tr['extended'] else "initial_stop_touch"
                closed_this_step.append((t, exit_price, reason))
                continue
                
            # Check checkpoint
            # Checkpoint target
            due = tr['sessions'] >= tr['cp_sessions']
            if not tr['extended'] and due:
                healthy = (c > entry_price) and (c >= sma20)
                if healthy:
                    tr['extended'] = True
                    tr['stop'] = max(stop, entry_price * 1.001, trail)
                else:
                    # Sell next open (or close)
                    closed_this_step.append((t, c, "checkpoint_momentum_not_healthy"))
                    continue
            elif tr['extended']:
                tr['stop'] = max(stop, trail)
                
        for t, exit_price, reason in closed_this_step:
            tr = open_trades.pop(t)
            net_ret = (exit_price * (1 - slip)) / (tr['entry_price'] * (1 + slip)) - 1
            tr['exit_price'] = exit_price
            tr['exit_date'] = date
            tr['net_return'] = net_ret
            tr['exit_reason'] = reason
            trades.append(tr)
            
            # Update history
            own = own_hist[t]
            own['n'] += 1
            all_hist['n'] += 1
            if net_ret > 0:
                own['wins'] += 1
                own['winSessions'] += tr['sessions']
                all_hist['wins'] += 1
                all_hist['winSessions'] += tr['sessions']
                
        # 2. Check signals for unheld tickers
        if s_i >= len(dev_sessions) - 1:
            continue
        next_date = dev_sessions[s_i + 1]
        
        for t in byob_tickers:
            if t in open_trades:
                continue
            td = tickers_data[t]
            if date not in td['date_to_idx'] or next_date not in td['date_to_idx']:
                continue
            k = td['date_to_idx'][date]
            if k < 50:
                continue
            c = td['c'][k]
            o = td['o'][k]
            h = td['h'][k]
            l = td['l'][k]
            v = td['v'][k]
            sma20 = td['sma20'][k]
            sma50 = td['sma50'][k]
            avgVol = td['avgVol'][k]
            hi20 = td['hi20'][k]
            lo20 = td['lo20'][k]
            ret20 = td['ret20'][k]
            a = td['atr14'][k]
            
            if any(np.isnan(x) for x in [sma20, sma50, avgVol, hi20, lo20, ret20, a]):
                continue
            if not (c > sma20 and sma20 > sma50):
                continue
            breakout = c >= hi20 * 0.98
            bounce = (l <= sma20 * 1.02) and (c > o)
            if not (breakout or bounce):
                continue
                
            T = 0.5 * np.clip((ret20 / 0.15) * 100, 0, 100) + 0.5 * np.clip(((c - lo20) / max(hi20 - lo20, 1e-4)) * 100, 0, 100)
            range_pos = (c - l) / max(h - l, 1e-4)
            V = 0.5 * np.clip((v / avgVol / 2) * 100, 0, 100) + 0.5 * range_pos * 100
            R = np.clip(100 - (a / c / 0.08) * 50 - max(0, (c - sma20) / a - 2) * 25, 0, 100)
            
            own = own_hist[t]
            if use_bayes_h:
                # Bayesian shrinkage: prior win rate ~40% with strength 5
                H = ((own['wins'] + 2.0) / (own['n'] + 5.0)) * 100
                score = (0.25 * H + 0.15 * T + 0.10 * V + 0.10 * R) / 0.60
            else:
                H = (own['wins'] / own['n']) * 100 if own['n'] >= 2 else None
                if H is not None:
                    score = (0.25 * H + 0.15 * T + 0.10 * V + 0.10 * R) / 0.60
                else:
                    score = (0.15 * T + 0.10 * V + 0.10 * R) / 0.35
                    
            if score < 60:
                continue
                
            # Checkpoint determination
            if own['wins'] >= 3:
                cp_sessions = max(1, round(own['winSessions'] / own['wins']))
            elif all_hist['wins'] >= 5:
                cp_sessions = max(1, round(all_hist['winSessions'] / all_hist['wins']))
            else:
                cp_sessions = 10 # 14 calendar days ≈ 10 sessions
                
            # Initial stop determination
            next_k = td['date_to_idx'][next_date]
            next_open = td['o'][next_k]
            
            atr_mult = 2.5 if (high_beta_stop and t in ['NVDA', 'AMD', 'MRVL', 'SHOP']) else 2.0
            initial_stop = next_open - atr_mult * a
            
            open_trades[t] = {
                'ticker': t, 'entry_date': next_date, 'entry_price': next_open,
                'stop': initial_stop, 'peak': next_open, 'sessions': 0,
                'cp_sessions': cp_sessions, 'extended': False
            }
            
    # Calculate performance metrics
    tdf = pd.DataFrame(trades)
    n = len(tdf)
    if n == 0:
        return {'name': variant_name, 'trades': 0}
    wins = tdf[tdf['net_return'] > 0]
    losses = tdf[tdf['net_return'] <= 0]
    win_rate = len(wins) / n * 100
    gross_gains = wins['net_return'].sum()
    gross_losses = abs(losses['net_return'].sum())
    pf = gross_gains / gross_losses if gross_losses > 0 else 99.0
    avg_net = tdf['net_return'].mean() * 100
    
    # Per-ticker counts
    ticker_counts = tdf['ticker'].value_counts().to_dict()
    nvda_trades = len(tdf[tdf['ticker'] == 'NVDA'])
    nvda_wins = len(tdf[(tdf['ticker'] == 'NVDA') & (tdf['net_return'] > 0)])
    nvda_net = tdf[tdf['ticker'] == 'NVDA']['net_return'].sum() * 100 if nvda_trades > 0 else 0
    
    return {
        'name': variant_name,
        'trades': n,
        'win_rate': f"{win_rate:.1f}%",
        'profit_factor': f"{pf:.3f}",
        'avg_net': f"{avg_net:+.2f}%",
        'total_sum_net': f"{tdf['net_return'].sum()*100:+.1f}%",
        'nvda_trades': f"{nvda_trades} (wins: {nvda_wins}, sum net: {nvda_net:+.1f}%)"
    }

print("RUNNING REPLAY VARIANTS ON DEVELOPMENT DATA (2020-07 to 2024-06):")
res1 = run_sim("V1 Baseline (Raw H, 2.0x ATR Stop)", use_bayes_h=False, high_beta_stop=False)
res2 = run_sim("Variant 1: Bayesian Smoothed H", use_bayes_h=True, high_beta_stop=False)
res3 = run_sim("Variant 2: Bayesian H + 2.5x High-Beta ATR Stop", use_bayes_h=True, high_beta_stop=True)

print(pd.DataFrame([res1, res2, res3]).to_string(index=False))

```
