import { describe, expect, it } from 'vitest';
import { buildResearchQueue, RESEARCH_QUEUE_VERSION, selectQueueTickers, type QueueQualification } from './queue.js';

const q = (ticker: string, score: number | null, department = 'day-2-day', version = department): QueueQualification => ({ ticker, department, version, score, signalDate: '2027-01-01' });
const queue = (qualifications: QueueQualification[], guaranteed: Record<string, readonly string[]> = {}) => buildResearchQueue({ asOf: '2027-01-01', qualifications, guaranteed });

describe('shared ranked research queue', () => {
  it('orders by the full score rather than a rounded display percentage', () => {
    const built = queue([q('LOW', 95.7832), q('HIGH', 95.7839)]);
    expect(built.lanes[0]?.entries.map((entry) => entry.ticker)).toEqual(['HIGH', 'LOW']);
    expect(built.lanes[0]?.entries[0]?.score).toBe(95.7839);
  });

  it('does not invent a cross-department score comparator', () => {
    const built = queue([q('LOW', 10, 'day-2-day'), q('HIGH', 99, 'sports')]);
    expect(built.lanes.map((lane) => lane.department)).toEqual(['day-2-day', 'sports']);
    const selected = selectQueueTickers(built, null, { maxRanked: 2, guaranteed: [] });
    expect(selected.ranked.map((entry) => entry.ticker)).toEqual(['LOW', 'HIGH']);
  });

  it('always covers guaranteed names and deduplicates a shared ticker', () => {
    const built = queue([q('NKE', 99), q('AAA', 80)], { sports: ['NKE', 'NKE'] });
    const selected = selectQueueTickers(built, null, { maxRanked: 1, guaranteed: ['NKE'] });
    expect(selected.tickers).toEqual(['NKE', 'AAA']);
    expect(selected.ranked.map((entry) => entry.ticker)).toEqual(['AAA']);
  });

  it('resumes at the saved lane position and wraps only after the lane is finished', () => {
    const built = queue([q('AAA', 90), q('BBB', 80), q('CCC', 70)]);
    const first = selectQueueTickers(built, null, { maxRanked: 1, guaranteed: [] });
    const second = selectQueueTickers(built, first.checkpoint, { maxRanked: 1, guaranteed: [] });
    const third = selectQueueTickers(built, second.checkpoint, { maxRanked: 1, guaranteed: [] });
    const fourth = selectQueueTickers(built, third.checkpoint, { maxRanked: 1, guaranteed: [] });
    expect([first, second, third, fourth].map((run) => run.ranked[0]?.ticker)).toEqual(['AAA', 'BBB', 'CCC', 'AAA']);
    expect(first.checkpoint.version).toBe(RESEARCH_QUEUE_VERSION);
  });

  it('retries the same batch when its checkpoint was not saved', () => {
    const built = queue([q('AAA', 90), q('BBB', 80)]);
    const first = selectQueueTickers(built, null, { maxRanked: 1, guaranteed: [] });
    const retry = selectQueueTickers(built, null, { maxRanked: 1, guaranteed: [] });
    expect(retry.ranked.map((entry) => entry.ticker)).toEqual(first.ranked.map((entry) => entry.ticker));
  });

  it('keeps unscored qualifiers visible without inventing a score', () => {
    const built = queue([q('SCORED', 70), q('UNSCORED', null)]);
    expect(built.unscored).toBe(1);
    expect(built.lanes[0]?.entries.map((entry) => entry.ticker)).toEqual(['SCORED', 'UNSCORED']);
    expect(built.lanes[0]?.entries[1]?.score).toBeNull();
  });
});
