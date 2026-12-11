export function selectRange(points, range, start = '', end = '') {
  if (!points.length) return [];
  const last = points.at(-1).date;
  let cutoff = '';
  if (range === 'YTD') cutoff = `${last.slice(0, 4)}-01-01`;
  if (range === '1Y' || range === '6M') {
    const date = new Date(`${last}T12:00:00Z`);
    date.setUTCMonth(date.getUTCMonth() - (range === '1Y' ? 12 : 6));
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
