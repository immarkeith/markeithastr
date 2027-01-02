import { appendFile, readFile } from 'node:fs/promises';
import { NewsStore } from '../src/news-evidence/store.js';
import { NEWS_REQUESTS_PER_DAY, finnhubPauseMs, newsDays, newsDue, verifiedAlpaca, verifiedFinnhub } from '../src/news-evidence/policy.js';
import { LimitKeeper } from '../src/news-evidence/limit-keeper.js';
import { selectQueueTickers, type QueueCheckpoint, type ResearchQueue } from '../src/news-evidence/queue.js';
import { collectNews } from '../src/news-evidence/collect.js';
import { collectFinnhub } from '../src/news-evidence/finnhub.js';
import { easternDate, easternDateTimeToUtc, addUtcDays } from '../src/market-data/calendar.js';
import { AlpacaMarketDataClient } from '../src/market-data/alpaca.js';
import { readSummary } from '../src/market-data/sip-market.js';
import { openSipFiles } from '../src/market-data/sip-files.js';
import { automaticGroups } from './retention-screen.js';
import type { SupabaseClient } from '@supabase/supabase-js';

const lines: string[] = [];
/** Alpaca first: every article, one UTC day at a time; finished days are not pulled again. */
async function alpaca(store: NewsStore, start: string, needed: string, now: Date, headers: Record<string, string>): Promise<boolean> {
  const quota = await store.quota();
  if (!verifiedAlpaca(quota, now)) { lines.push('Alpaca News: held, run the private API quota diagnostic first.'); return false; }
  const days = newsDays(start, now);
  // The 80-request ceiling is per UTC day; a Saturday lookback may cover several days.
  const keeper = new LimitKeeper({ quota: quota!, maxRequests: NEWS_REQUESTS_PER_DAY * Math.max(1, days.length), reserve: 20, minIntervalMs: 500 });
  let ok = true;
  for (const day of days) {
    if (day.start > needed || await store.complete(day.start, day.end < needed ? day.end : needed)) continue;
    const result = await collectNews(day.start, day.end, headers, (rows) => store.saveArticles(rows), keeper.fetch, 0);
    await store.run({ provider: 'alpaca', start_at: day.start, end_at: day.end, ...result });
    lines.push(`Alpaca ${day.start.slice(0, 10)}: ${result.status}; requests ${result.requests}; articles received ${result.received}; new ${result.saved}.${result.failure_reason ? ` Note: ${result.failure_reason}.` : ''}`);
    if (result.status !== 'complete_response') ok = false;
    if (result.status === 'http_error' || result.status === 'failed') break;
  }
  if (ok && !lines.length) lines.push('Alpaca News: already collected for this range.');
  return ok;
}
/** Finnhub second: general news, guaranteed department lists, then the next bounded ranked batch. */
async function savedQueue(): Promise<ResearchQueue | null> {
  const text = await readFile('data/research/queue.json', 'utf8').catch(() => null);
  return text ? JSON.parse(text) as ResearchQueue : null;
}
async function finnhub(store: NewsStore, start: string, needed: string, now: Date): Promise<boolean> {
  const key = process.env['FINNHUB_API_KEY'];
  if (!key) { lines.push('Finnhub: FINNHUB_API_KEY is not configured.'); return false; }
  const quota = await store.quota('finnhub', 'FINNHUB_API_KEY');
  if (!verifiedFinnhub(quota, now)) { lines.push('Finnhub: held, run the private API quota diagnostic first.'); return false; }
  const from = start + 'T00:00:00.000Z', end = now.toISOString();
  const groups = await automaticGroups(easternDate(now));
  const fixed = [...new Set([...(groups.sports ?? []), ...(groups.byob ?? []), ...(groups['consumer-entertainment'] ?? [])])];
  const queue = await savedQueue();
  let tickers = fixed, ranked = 0, checkpoint: QueueCheckpoint | null = null;
  if (queue) {
    const selection = selectQueueTickers(queue, await store.queueState('finnhub'), { guaranteed: fixed });
    tickers = selection.tickers;
    ranked = selection.ranked.length;
    // A failed or partial batch does not advance: the next run retries it.
    if (selection.ranked.length) checkpoint = selection.checkpoint;
  }
  const keeper = new LimitKeeper({ quota: quota!, maxRequests: 1 + tickers.length, minIntervalMs: finnhubPauseMs(quota!.request_limit!) });
  const { companies, trimmed, noAccess, ...result } = await collectFinnhub({ start: from, end, tickers, key, pauseMs: 0, call: keeper.fetch, saved: () => store.articles(from, end), save: (rows) => store.saveArticles(rows) });
  await store.run({ provider: 'finnhub', start_at: from, end_at: end, ...result });
  if (checkpoint && (result.status === 'complete_response' || result.status === 'newest_only')) {
    try { await store.saveQueueState('finnhub', queue!.asOf, checkpoint); }
    catch { lines.push('Finnhub: queue checkpoint could not be saved; this batch will be retried.'); return false; }
  }
  lines.push(`Finnhub: ${result.status}; companies ${companies} of ${tickers.length}; ranked ${ranked}${queue ? `; queue ${queue.asOf}` : '; ranked queue not saved yet'}; articles received ${result.received}; new ${result.saved}; older ones left out ${trimmed}.${noAccess.length ? ` Not on the free plan: ${noAccess.join(', ')}.` : ''}${result.failure_reason ? ` Reason: ${result.failure_reason}.` : ''}`);
  return result.status === 'complete_response' || result.status === 'newest_only';
}
async function main() {
  const now = new Date(), today = easternDate(now), saturday = process.argv.includes('--saturday');
  if (!saturday && now < easternDateTimeToUtc(today, '16:30')) { console.log('News held until after 4:30 PM Eastern.'); return; }
  const db = (await import('../src/integrations/supabase/client.server.js')).supabaseAdmin as unknown as SupabaseClient, store = new NewsStore(db);
  const key = process.env['ALPACA_LIVE_KEY_ID'], secret = process.env['ALPACA_LIVE_SECRET_KEY'];
  if (!key || !secret) throw Error('Alpaca News credentials not configured');
  // Calendar precedes news; never infer holidays from weekdays. No news provider calls before all gates pass.
  const sessions = await new AlpacaMarketDataClient({ keyId: key, secretKey: secret }).getCalendar(addUtcDays(today, -10), today);
  const date = saturday ? sessions.at(-1)?.date : today;
  const reconciled = date && await readSummary(await openSipFiles(db, { create: false }), date) ? date : null;
  const due = newsDue(now, sessions, reconciled, saturday);
  if (!due) { console.log('News held: successful reconciled session required, after 4:30 PM Eastern (or Saturday lookback).'); return; }
  // Weekdays go back to the previous session, so evenings, weekends and holidays leave no hole.
  const start = saturday ? addUtcDays(today, -7) : sessions.filter((s) => s.date < due).at(-1)?.date ?? addUtcDays(due, -1);
  const needed = (saturday ? now : easternDateTimeToUtc(due, '16:30')).toISOString();
  let ok = true;
  for (const [name, collect] of [['Alpaca News', () => alpaca(store, start, needed, now, { 'APCA-API-KEY-ID': key, 'APCA-API-SECRET-KEY': secret })], ['Finnhub', () => finnhub(store, start, needed, now)]] as const) {
    // One provider failing never stops the other.
    try { if (!await collect()) ok = false; } catch { ok = false; lines.push(`${name}: failed or was held by an evidence or storage check.`); }
  }
  const summary = `### Shared news evidence\n${lines.map((l) => `- ${l}`).join('\n')}\n\nAll seven departments use the same saved evidence; no trading rules changed.\n`;
  console.log(summary);
  if (process.env['GITHUB_STEP_SUMMARY']) await appendFile(process.env['GITHUB_STEP_SUMMARY'], summary);
  if (!ok) { console.error('::error::Shared news is unfinished; see the summary. Prices are unaffected.'); process.exitCode = 1; }
}
main().catch(() => { console.error('::error::Shared news failed or was held by an evidence gate; prices are unaffected.'); process.exitCode = 1; });
