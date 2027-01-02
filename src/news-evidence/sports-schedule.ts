import { QuotaHold, fetchThrottled } from './limit-keeper.js';
import { digest, publishedQuota, sourceGate } from './policy.js';
import type { NewsResult } from './collect.js';

/** Terms read January 2, 2027: official API data may be stored locally; the free plan is for lookup while developing and testing. */
export const SPORTS_TERMS = 'https://www.thesportsdb.com/docs_terms_of_use.php';
export const SPORTS_QUOTA = publishedQuota({ provider: 'thesportsdb', credential_slot: 'THESPORTSDB', request_limit: 30, window_seconds: 60, effective_at: '2027-01-02T00:00:00Z', source: 'https://www.thesportsdb.com/docs_api_guide.php', plan: 'free' });
/** Half the published 30 a minute: on January 2, 2027 it refused requests paced at about 24 a minute. */
export const SPORTS_PAUSE_MS = 4000;
/** The free plan returns at most three games for one league and day, so a busy day is never treated as complete. */
export const FREE_DAY_CAP = 3;
export const SPORTS_LEAGUES: Readonly<Record<string, string>> = {
  '4391': 'NFL', '4479': 'NCAA football', '4607': 'NCAA basketball', '4387': 'NBA', '4380': 'NHL', '4424': 'MLB', '4516': 'WNBA', '4444': 'WWE',
};

export type ScheduleStatus = 'scheduled' | 'final' | 'postponed' | 'cancelled';
export type ScheduleRecord = {
  record_key: string; source: string; event_id: string; league_id: string; league: string; name: string;
  event_date: string; starts_at: string | null; status: ScheduleStatus; details: Record<string, string | null>;
};
export type ScheduleResult = NewsResult & { days: number; truncated: number; inProgress: number };

const value = (v: unknown): string | null => typeof v === 'string' && v.trim() ? v.trim().slice(0, 300) : null;
function statusOf(row: Record<string, unknown>): ScheduleStatus | null {
  const s = (value(row['strStatus']) ?? '').toUpperCase();
  if (/^(?:CANC|CANCELLED|CANCELED|ABD|ABANDONED)$/.test(s)) return 'cancelled';
  if (row['strPostponed'] === 'yes' || /^(?:PST|POST|POSTPONED)$/.test(s)) return 'postponed';
  if (/^(?:FT|AOT|AET|AP|PEN|MATCH FINISHED|FINISHED|FINAL)$/.test(s)) return 'final';
  return ['', 'NS', 'TBD', 'NOT STARTED'].includes(s) ? 'scheduled' : null;
}

/** A changed time, status or final score is a new revision; a live score is skipped so it never becomes a result. */
export function scheduleRecord(row: Record<string, unknown>): ScheduleRecord | 'in_progress' | null {
  const event_id = value(row['idEvent']), league_id = value(row['idLeague']), name = value(row['strEvent']), event_date = value(row['dateEvent']);
  if (!event_id || !league_id || !name || !event_date || !/^\d{4}-\d{2}-\d{2}$/.test(event_date)) return null;
  const status = statusOf(row);
  if (!status) return 'in_progress';
  const stamp = value(row['strTimestamp']), at = stamp ? Date.parse(/(?:Z|[+-]\d{2}:?\d{2})$/.test(stamp) ? stamp : stamp + 'Z') : NaN;
  const final = status === 'final';
  const content = {
    event_id, league_id, league: value(row['strLeague']) ?? league_id, name, event_date,
    starts_at: Number.isFinite(at) ? new Date(at).toISOString() : null, status, // A date without a time stays without a time.
    details: {
      sport: value(row['strSport']), season: value(row['strSeason']), round: value(row['intRound']), venue: value(row['strVenue']),
      home_team: value(row['strHomeTeam']), away_team: value(row['strAwayTeam']),
      home_score: final ? value(row['intHomeScore']) : null, away_score: final ? value(row['intAwayScore']) : null,
    },
  };
  return { record_key: `thesportsdb:${event_id}:${digest(JSON.stringify(content)).slice(0, 24)}`, source: 'thesportsdb', ...content };
}

/** One request per league and day. A throttled reply waits, slows the rest of the run and is tried once more. */
export async function collectSchedule(options: {
  dates: readonly string[]; leagues: readonly string[]; key: string; call: typeof fetch; save: (rows: ScheduleRecord[]) => Promise<number>;
}): Promise<ScheduleResult> {
  const result: ScheduleResult = { status: 'complete_response', requests: 0, received: 0, saved: 0, failure_reason: null, days: 0, truncated: 0, inProgress: 0 };
  if (!sourceGate(SPORTS_TERMS, SPORTS_QUOTA.request_limit, SPORTS_QUOTA.observed_at)) return { ...result, status: 'http_error', failure_reason: 'TheSportsDB terms or limit are not recorded' };
  const call: typeof fetch = (input, init) => { result.requests++; return options.call(input, init); };
  const found = new Map<string, ScheduleRecord>();
  let failed = 0;
  collect: for (const date of options.dates) for (const league of options.leagues) {
    try {
      const r = await fetchThrottled(call, `https://www.thesportsdb.com/api/v1/json/${encodeURIComponent(options.key)}/eventsday.php?${new URLSearchParams({ d: date, l: league })}`);
      if (r.status === 401 || r.status === 403 || r.status === 429) { result.status = 'http_error'; result.failure_reason = `TheSportsDB HTTP ${r.status}`; break collect; }
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const body = await r.json() as { events?: unknown } | null;
      if (!body || !('events' in body) || (body.events !== null && !Array.isArray(body.events))) throw new Error('Invalid response');
      const events = (body.events ?? []) as Record<string, unknown>[];
      result.received += events.length;
      result.days++;
      if (events.length >= FREE_DAY_CAP) result.truncated++;
      for (const row of events) {
        const record = scheduleRecord(row);
        if (record === 'in_progress') result.inProgress++; else if (record) found.set(record.record_key, record);
      }
    } catch (e) {
      if (e instanceof QuotaHold) { result.status = 'partial'; result.failure_reason = e.message; break collect; }
      if (++failed >= 5) break collect;
    }
  }
  if (failed && result.status === 'complete_response') { result.status = 'partial'; result.failure_reason = `${failed} TheSportsDB request(s) failed`; }
  // Free replies are capped, so this is a sample of the schedule and never proof that a day is fully covered.
  if (result.status === 'complete_response' && result.truncated) result.status = 'possibly_truncated';
  try { result.saved = await options.save([...found.values()]); }
  catch { result.status = 'failed'; result.failure_reason = 'Sports schedule save failed'; }
  return result;
}
