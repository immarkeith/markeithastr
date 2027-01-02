import { describe, expect, it } from 'vitest';
import { LimitKeeper } from './limit-keeper.js';
import { SPORTS_PAUSE_MS, SPORTS_QUOTA, collectSchedule, scheduleRecord } from './sports-schedule.js';
import type { ScheduleRecord } from './sports-schedule.js';

const game = (id: string, extra: Record<string, unknown> = {}) => ({ idEvent: id, idLeague: '4387', strLeague: 'NBA', strEvent: 'A vs B', dateEvent: '2027-01-02', strTimestamp: '2027-01-02T18:00:00', strStatus: 'NS', strPostponed: 'no', ...extra });
const record = (row: Record<string, unknown>) => scheduleRecord(row) as ScheduleRecord;
const reply = (events: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify({ events }), { status, headers });

describe('TheSportsDB schedule', () => {
  it('keeps one record for an unchanged game and a new revision for its final score', () => {
    const before = record(game('1')), again = record(game('1')), after = record(game('1', { strStatus: 'FT', intHomeScore: '101', intAwayScore: '99' }));
    expect(again.record_key).toBe(before.record_key);
    expect(after.record_key).not.toBe(before.record_key);
    expect(after).toMatchObject({ status: 'final', details: { home_score: '101', away_score: '99' } });
  });
  it('never saves a live score as a result', () => {
    expect(scheduleRecord(game('1', { strStatus: 'Q4', intHomeScore: '90' }))).toBe('in_progress');
  });
  it('leaves an unknown start time empty instead of inventing midnight', () => {
    expect(record(game('1', { strTimestamp: null })).starts_at).toBeNull();
  });
  it('waits, slows down and retries once when throttled, and paces below thirty a minute', async () => {
    expect(60_000 / SPORTS_PAUSE_MS).toBeLessThan(30);
    let now = Date.parse('2027-01-02T12:00:00Z'), n = 0; const sleeps: number[] = [];
    const keeper = new LimitKeeper({ quota: SPORTS_QUOTA, maxRequests: 9, minIntervalMs: SPORTS_PAUSE_MS, now: () => new Date(now), sleep: async (ms) => { sleeps.push(ms); now += ms; },
      call: (async () => n++ === 0 ? reply(null, 429, { 'retry-after': '94' }) : reply([game(String(n))])) as typeof fetch });
    const result = await collectSchedule({ dates: ['2027-01-02'], leagues: ['4387', '4391'], key: '123', call: keeper.fetch, save: async (r) => r.length });
    expect(sleeps).toEqual([94_000, SPORTS_PAUSE_MS * 2]);
    expect(result).toMatchObject({ status: 'complete_response', requests: 3, saved: 2 });
  });
  it('stops after a second refusal', async () => {
    const result = await collectSchedule({ dates: ['2027-01-02', '2027-01-03'], leagues: ['4387'], key: '123', call: (async () => reply(null, 429)) as typeof fetch, save: async (r) => r.length });
    expect(result).toMatchObject({ status: 'http_error', requests: 2, failure_reason: 'TheSportsDB HTTP 429' });
  });
  it('reports a full three-game reply as possibly cut off and removes duplicates', async () => {
    const result = await collectSchedule({ dates: ['2027-01-02', '2027-01-03'], leagues: ['4387'], key: '123', call: (async () => reply([game('1'), game('2'), game('3')])) as typeof fetch, save: async (r) => r.length });
    expect(result).toMatchObject({ status: 'possibly_truncated', received: 6, saved: 3, truncated: 2 });
  });
  it('treats an unreadable reply as a failure, not an empty day', async () => {
    const result = await collectSchedule({ dates: ['2027-01-02'], leagues: ['4387'], key: '123', call: (async () => new Response('', { status: 200 })) as typeof fetch, save: async (r) => r.length });
    expect(result.status).toBe('partial');
  });
});
