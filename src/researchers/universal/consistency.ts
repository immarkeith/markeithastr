import type { Outcome } from './rules';

/** Display evidence only: positive average finished-trade return in each fully elapsed calendar month. */
export function monthlyConsistency(outcomes: readonly Outcome[], through: string) {
  const months = new Map<string, { sum: number; count: number }>();
  for (const o of outcomes) {
    if (o.status !== 'closed' || !o.exitDate || o.exitDate > through || o.exitDate.slice(0, 7) >= through.slice(0, 7)) continue;
    const key = o.exitDate.slice(0, 7), group = months.get(key) ?? { sum: 0, count: 0 };
    group.sum += o.netReturn; group.count++; months.set(key, group);
  }
  const positive = [...months.values()].filter(m => m.sum / m.count > 0).length;
  return { periods: months.size, positive, ratePct: months.size ? Number((100 * positive / months.size).toFixed(4)) : null,
    definition: 'Fully elapsed calendar months with positive average finished-trade returns; months without finished trades omitted' };
}