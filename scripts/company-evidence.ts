import { appendFile, readFile } from 'node:fs/promises';
import type { SupabaseClient } from '@supabase/supabase-js';
import { LimitKeeper } from '../src/news-evidence/limit-keeper.js';
import { selectQueueTickers, type ResearchQueue } from '../src/news-evidence/queue.js';
import { NewsStore } from '../src/news-evidence/store.js';
import { SEC_LOOKBACK_DAYS, SEC_PAUSE_MS, SEC_QUOTA, collectSec } from '../src/news-evidence/sec.js';
import { SPORTS_LEAGUES, SPORTS_PAUSE_MS, SPORTS_QUOTA, collectSchedule } from '../src/news-evidence/sports-schedule.js';
import { addUtcDays, easternDate } from '../src/market-data/calendar.js';
import { automaticGroups } from './retention-screen.js';

/**
 * Usage: bun run scripts/company-evidence.ts [--write] [--only sec|sports] [--limit N]
 * Without --write it asks the providers, reports what it found and saves nothing. --limit is for small checks and never moves the queue.
 */
const arg = (name: string) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : undefined; };
const write = process.argv.includes('--write'), only = arg('only'), limit = arg('limit') === undefined ? null : Number(arg('limit'));
const lines: string[] = [];
const MAX_WAIT_MS = 180_000, RETRIES = 10;
const nothing = async (rows: unknown[]) => rows.length;
const counted = write ? 'new' : 'would be checked for saving';

async function sec(store: NewsStore | null, now: Date): Promise<boolean> {
  const today = easternDate(now), groups = await automaticGroups(today);
  const fixed = [...new Set([...(groups.sports ?? []), ...(groups.byob ?? []), ...(groups['consumer-entertainment'] ?? [])])];
  const queue = JSON.parse(await readFile('data/research/queue.json', 'utf8').catch(() => 'null')) as ResearchQueue | null;
  const selection = queue ? selectQueueTickers(queue, store ? await store.queueState('sec_edgar') : null, { guaranteed: fixed }) : null;
  const tickers = (selection?.tickers ?? fixed).slice(0, limit ?? undefined), since = addUtcDays(today, -SEC_LOOKBACK_DAYS);
  const keeper = new LimitKeeper({ quota: SEC_QUOTA, maxRequests: 1 + tickers.length + RETRIES, minIntervalMs: SEC_PAUSE_MS, maxWaitMs: MAX_WAIT_MS });
  const { companies, notListed, ...result } = await collectSec({ tickers, since, contact: process.env['SEC_CONTACT_EMAIL'] ?? '', call: keeper.fetch, save: store ? (rows) => store.saveFilings(rows) : nothing });
  const ok = result.status === 'complete_response';
  await store?.run({ provider: 'sec_edgar', start_at: `${since}T00:00:00.000Z`, end_at: now.toISOString(), ...result });
  // Only a complete batch advances the queue; anything else is retried next time.
  if (store && ok && limit === null && selection?.ranked.length) await store.saveQueueState('sec_edgar', queue!.asOf, selection.checkpoint);
  lines.push(`SEC filings: ${result.status}; companies ${companies}; ranked ${selection?.ranked.length ?? 0}; filings since ${since} ${result.received}; ${counted} ${result.saved}; requests ${result.requests}.${notListed.length ? ` Not in SEC's ticker list: ${notListed.join(', ')}.` : ''}${result.failure_reason ? ` Reason: ${result.failure_reason}.` : ''}`);
  return ok;
}
async function sports(store: NewsStore | null, now: Date): Promise<boolean> {
  const key = process.env['THESPORTSDB_API_KEY'];
  if (!key) { lines.push('TheSportsDB: THESPORTSDB_API_KEY is not configured.'); return false; }
  const today = easternDate(now), leagues = Object.keys(SPORTS_LEAGUES);
  const dates = Array.from({ length: 10 }, (_, i) => addUtcDays(today, i - 2)).slice(0, limit ?? undefined); // Two days back for final scores, a week ahead.
  const keeper = new LimitKeeper({ quota: SPORTS_QUOTA, maxRequests: dates.length * leagues.length + RETRIES, minIntervalMs: SPORTS_PAUSE_MS, maxWaitMs: MAX_WAIT_MS });
  const { days, truncated, inProgress, ...result } = await collectSchedule({ dates, leagues, key, call: keeper.fetch, save: store ? (rows) => store.saveSchedule(rows) : nothing });
  await store?.run({ provider: 'thesportsdb', start_at: `${dates[0]}T00:00:00.000Z`, end_at: `${dates.at(-1)}T23:59:59.999Z`, ...result });
  lines.push(`TheSportsDB: ${result.status}; league-days ${days} of ${dates.length * leagues.length}; games ${result.received}; ${counted} ${result.saved}; still being played ${inProgress}; league-days at the free plan's three-game cap ${truncated}; requests ${result.requests}${keeper.intervalMs > SPORTS_PAUSE_MS ? `; slowed to one every ${keeper.intervalMs / 1000} seconds` : ''}.${result.failure_reason ? ` Reason: ${result.failure_reason}.` : ''}`);
  return result.status === 'complete_response' || result.status === 'possibly_truncated';
}
async function main() {
  if (only !== undefined && only !== 'sec' && only !== 'sports') throw new Error('--only must be sec or sports');
  if (limit !== null && (!Number.isSafeInteger(limit) || limit < 1)) throw new Error('--limit must be a positive whole number');
  const now = new Date();
  const store = write ? new NewsStore((await import('../src/integrations/supabase/client.server.js')).supabaseAdmin as unknown as SupabaseClient) : null;
  let ok = true;
  for (const [id, name, collect] of [['sec', 'SEC filings', sec], ['sports', 'TheSportsDB', sports]] as const) {
    if (only && only !== id) continue;
    // One provider failing never stops the other.
    try { if (!await collect(store, now)) ok = false; } catch { ok = false; lines.push(`${name}: failed or was held by a storage or evidence check.`); }
  }
  const summary = `### Filings and sports schedule (${write ? 'saved' : 'check only, nothing saved'})\n${lines.map((l) => `- ${l}`).join('\n')}\n\nEvidence only: no prices, formulas or trading rules changed.\n`;
  console.log(summary);
  if (process.env['GITHUB_STEP_SUMMARY']) await appendFile(process.env['GITHUB_STEP_SUMMARY'], summary);
  if (!ok) { console.error('::error::Filings or sports schedule are unfinished; see the summary. Prices are unaffected.'); process.exitCode = 1; }
}
main().catch((e: unknown) => { console.error(`::error::${e instanceof Error ? e.message : 'Evidence collection failed'}`); process.exitCode = 1; });
