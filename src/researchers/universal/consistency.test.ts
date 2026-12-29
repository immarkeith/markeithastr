import { describe, it, expect } from 'vitest';
import { monthlyConsistency } from './consistency';
import type { Outcome } from './rules';
const trade = (exitDate: string, netReturn: number): Outcome => ({ ticker: 'TEST', entryDate: '2026-01-01', exitDate, netReturn, sessions: 1, status: 'closed' });
describe('display consistency', () => {
  it('measures positive completed months, not profitable-trade rate or accuracy', () => {
    expect(monthlyConsistency([trade('2026-01-05', .03), trade('2026-01-06', -.01), trade('2026-02-06', -.01)], '2026-03-10')).toMatchObject({ periods: 2, positive: 1, ratePct: 50 });
  });
  it('excludes open trades, incomplete months and future evaluations', () => {
    expect(monthlyConsistency([{ ...trade('2026-01-05', .5), status: 'open' }, trade('2026-03-01', 1), trade('2026-04-01', 1)], '2026-03-10')).toMatchObject({ periods: 0, ratePct: null });
  });
});