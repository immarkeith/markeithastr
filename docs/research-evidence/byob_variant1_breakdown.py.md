# Archived exploratory source: byob_variant1_breakdown.py

Captured December 13, 2026. Evidence only, not a production module or a certification of its results. Original temporary paths are preserved. Do not rerun validation-period experiments to tune candidates.

SHA-256: `e85175bac3f50f6968ec53cf8162e20f3e50b55d0af8387b326b00d9796bdf48`

```python
import json, pandas as pd, numpy as np

# Run Variant 1 and inspect per-stock performance
from run_byob_variants import tickers_data, dev_sessions, byob_tickers

trades = []
own_hist = {t: {'n': 0, 'wins': 0, 'winSessions': 0} for t in byob_tickers}
all_hist = {'n': 0, 'wins': 0, 'winSessions': 0}
open_trades = {}
slip = 0.0005

for s_i, date in enumerate(dev_sessions):
    closed_this_step = []
    for t, tr in list(open_trades.items()):
        td = tickers_data[t]
        if date not in td['date_to_idx']: continue
        k = td['date_to_idx'][date]
        c, o, h, l, a, sma20 = td['c'][k], td['o'][k], td['h'][k], td['l'][k], td['atr14'][k], td['sma20'][k]
        tr['sessions'] += 1
        entry_price, stop = tr['entry_price'], tr['stop']
        tr['peak'] = max(tr['peak'], h)
        trail = tr['peak'] - 1.5 * a if not np.isnan(a) else -999
        if o <= stop:
            closed_this_step.append((t, o, "tightened_stop_gap_open" if tr['extended'] else "initial_stop_gap_open"))
            continue
        if l <= stop:
            closed_this_step.append((t, stop, "tightened_stop_touch" if tr['extended'] else "initial_stop_touch"))
            continue
        due = tr['sessions'] >= tr['cp_sessions']
        if not tr['extended'] and due:
            if (c > entry_price) and (c >= sma20):
                tr['extended'] = True
                tr['stop'] = max(stop, entry_price * 1.001, trail)
            else:
                closed_this_step.append((t, c, "checkpoint_momentum_not_healthy"))
                continue
        elif tr['extended']:
            tr['stop'] = max(stop, trail)
            
    for t, exit_price, reason in closed_this_step:
        tr = open_trades.pop(t)
        net_ret = (exit_price * (1 - slip)) / (tr['entry_price'] * (1 + slip)) - 1
        tr['exit_price'], tr['exit_date'], tr['net_return'], tr['exit_reason'] = exit_price, date, net_ret, reason
        trades.append(tr)
        own = own_hist[t]
        own['n'] += 1; all_hist['n'] += 1
        if net_ret > 0:
            own['wins'] += 1; own['winSessions'] += tr['sessions']
            all_hist['wins'] += 1; all_hist['winSessions'] += tr['sessions']
            
    if s_i >= len(dev_sessions) - 1: continue
    next_date = dev_sessions[s_i + 1]
    for t in byob_tickers:
        if t in open_trades: continue
        td = tickers_data[t]
        if date not in td['date_to_idx'] or next_date not in td['date_to_idx']: continue
        k = td['date_to_idx'][date]
        if k < 50: continue
        c, o, h, l, v, sma20, sma50, avgVol, hi20, lo20, ret20, a = (
            td['c'][k], td['o'][k], td['h'][k], td['l'][k], td['v'][k], td['sma20'][k],
            td['sma50'][k], td['avgVol'][k], td['hi20'][k], td['lo20'][k], td['ret20'][k], td['atr14'][k]
        )
        if any(np.isnan(x) for x in [sma20, sma50, avgVol, hi20, lo20, ret20, a]): continue
        if not (c > sma20 and sma20 > sma50): continue
        if not (c >= hi20 * 0.98 or ((l <= sma20 * 1.02) and (c > o))): continue
        T = 0.5 * np.clip((ret20 / 0.15) * 100, 0, 100) + 0.5 * np.clip(((c - lo20) / max(hi20 - lo20, 1e-4)) * 100, 0, 100)
        V = 0.5 * np.clip((v / avgVol / 2) * 100, 0, 100) + 0.5 * ((c - l) / max(h - l, 1e-4)) * 100
        R = np.clip(100 - (a / c / 0.08) * 50 - max(0, (c - sma20) / a - 2) * 25, 0, 100)
        own = own_hist[t]
        H = ((own['wins'] + 2.0) / (own['n'] + 5.0)) * 100
        score = (0.25 * H + 0.15 * T + 0.10 * V + 0.10 * R) / 0.60
        if score < 60: continue
        cp_sessions = max(1, round(own['winSessions'] / own['wins'])) if own['wins'] >= 3 else (
            max(1, round(all_hist['winSessions'] / all_hist['wins'])) if all_hist['wins'] >= 5 else 10
        )
        next_open = td['o'][td['date_to_idx'][next_date]]
        open_trades[t] = {
            'ticker': t, 'entry_date': next_date, 'entry_price': next_open,
            'stop': next_open - 2.0 * a, 'peak': next_open, 'sessions': 0,
            'cp_sessions': cp_sessions, 'extended': False
        }

tdf = pd.DataFrame(trades)
summary = []
for t in byob_tickers:
    st = tdf[tdf['ticker'] == t]
    n = len(st)
    if n == 0: continue
    w = st[st['net_return'] > 0]
    l = st[st['net_return'] <= 0]
    gains = w['net_return'].sum()
    losses = abs(l['net_return'].sum())
    pf = gains / losses if losses > 0 else 99.0
    summary.append({
        'ticker': t, 'trades': n, 'win_rate': len(w)/n*100, 'profit_factor': pf,
        'sum_net': st['net_return'].sum()*100, 'avg_win': w['net_return'].mean()*100 if len(w)>0 else 0,
        'avg_loss': l['net_return'].mean()*100 if len(l)>0 else 0,
        'med_hold': st['sessions'].median()
    })
print("="*80)
print("BYOB VARIANT 1 (BAYESIAN H) — INDIVIDUAL STOCK BREAKDOWN (Dev Data)")
print("="*80)
print(pd.DataFrame(summary).sort_values('profit_factor', ascending=False).to_string(index=False, formatters={
    'win_rate': '{:.1f}%'.format,
    'profit_factor': '{:.3f}'.format,
    'sum_net': '{:+.1f}%'.format,
    'avg_win': '{:+.2f}%'.format,
    'avg_loss': '{:+.2f}%'.format,
    'med_hold': '{:.0f}d'.format
}))

```
