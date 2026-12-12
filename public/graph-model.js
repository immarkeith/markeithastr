export function selectRange(points, range, start = '', end = '') {
  if (!points.length) return [];
  const last = points.at(-1).date;
  let cutoff = '';
  if (range === 'YTD') cutoff = `${last.slice(0, 4)}-01-01`;
  if (range === 'Today') cutoff = last;
  if (range === '1W') { const d = new Date(last + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate()-7); cutoff=d.toISOString().slice(0,10); }
  if (['1M','3M','6M','1Y','5Y'].includes(range)) {
    const date = new Date(`${last}T12:00:00Z`);
    date.setUTCMonth(date.getUTCMonth() - ({'1M':1,'3M':3,'6M':6,'1Y':12,'5Y':60}[range]));
    cutoff = date.toISOString().slice(0, 10);
  }
  if (range === 'CUSTOM') cutoff = start;
  return points.filter((point) => point.date >= cutoff && (range !== 'CUSTOM' || !end || point.date <= end));
}
export function plotValue(point, mode, series = 'net') {
  if (mode === 'drawdown') return -Number(point.drawdown);
  if (series === 'benchmark') return point.benchmark === null ? null : Number(point.benchmark);
  if (series === 'gross') return Number(point.gross) - 100;
  return Number(point.returnPct);
}
export function csvFor(points) {
  return ['date,net_index,gross_index,cumulative_net_return_pct,drawdown_pct,spy_return_pct,open_trades',
    ...points.map(p => [p.date,p.net,p.gross,p.returnPct,p.drawdown,p.benchmark ?? '',p.openTrades].join(','))].join('\n');
}

export function periodSeries(all, selected) {
  if (!selected.length) return [];
  const i = all.findIndex(p => p.date === selected[0].date);
  const prior = i > 0 ? all[i-1] : null;
  const base = prior ? Number(prior.net) : 100;
  if (!(base > 0)) throw new Error('Invalid saved equity base');
  return selected.map(p => ({...p, periodPct:(Number(p.net)/base-1)*100,
    spyPeriodPct:p.benchmark === null ? null : ((100+Number(p.benchmark))/(prior?.benchmark == null ? 100 : 100+Number(prior.benchmark))-1)*100 }));
}
