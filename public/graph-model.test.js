import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { selectRange, plotValue, csvFor } from './graph-model.js';
const data = JSON.parse(readFileSync(new URL('./data/sports-baseline.json', import.meta.url), 'utf8'));
describe('Saved Sports P&L baseline', () => {
  it('uses authentic saved points and reconciles the full run without regenerating P&L', () => {
    expect(data.points).toHaveLength(1418);
    expect(data.points[0].date).toBe('2021-04-19');
    expect(data.points.at(-1).date).toBe('2026-12-08');
    expect(Number(data.points.at(-1).returnPct)).toBeCloseTo(-57.040530, 6);
    expect(Number(data.points.at(-1).returnPct)).toBe(Number(data.metrics.total_return_net_pct));
  });
  it('retains original since-inception values when selecting a date window', () => {
    const year = selectRange(data.points, '1Y');
    expect(year[0].date >= '2025-12-08').toBe(true);
    expect(year.at(-1)).toEqual(data.points.at(-1));
    expect(plotValue(year.at(-1), 'return')).toBeCloseTo(-57.040530, 6);
  });
  it('restricts custom windows without inventing missing dates', () => {
    const selected = selectRange(data.points, 'CUSTOM', '2021-04-19', '2021-04-20');
    expect(selected.map(p=>p.date)).toEqual(['2021-04-19', '2021-04-20']);
    expect(selectRange(data.points,'CUSTOM','2030-01-01','2030-02-01')).toEqual([]);
  });
  it('keeps drawdown separate from performance and exports retained values', () => {
    expect(plotValue(data.points[0], 'drawdown')).toBe(-3.355083);
    expect(csvFor(data.points.slice(0,1))).toContain('2021-04-19,96.644917');
    expect(Number(data.metrics.verified_trades)).toBe(105);
    expect(Number(data.metrics.unresolved_trades)).toBe(9);
  });
});
