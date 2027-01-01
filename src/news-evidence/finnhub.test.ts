import { expect, it, vi } from 'vitest';
import { collectFinnhub, newFinnhubArticles } from './finnhub.js';
import { normalizeArticle } from './policy.js';
import type { Article } from './policy.js';

const start = '2026-12-31T00:00:00.000Z', end = '2026-12-31T21:35:00.000Z';
const at = Date.parse('2026-12-31T18:00:00Z') / 1000;
const item = (id: number, extra = {}) => ({ url: `https://finnhub.io/api/news?id=${id}`, headline: `Story ${id}`, summary: '', datetime: at + id, ...extra });
const run = (reply: (url: string) => Response, tickers = ['NKE', 'DIS'], saved: Article[] = []) => {
  const call = vi.fn(async (url: string | URL | Request) => reply(String(url))), save = vi.fn(async (a: Article[]) => a.length);
  return { call, save, result: collectFinnhub({ start, end, tickers, key: 'k', pauseMs: 0, saved: async () => saved, save, call: call as unknown as typeof fetch }) };
};
const json = (v: unknown) => new Response(JSON.stringify(v));

it('one story about two companies is saved once with both', async () => {
  const t = run((u) => json(u.includes('company-news') ? [item(1)] : []));
  expect((await t.result).status).toBe('complete_response');
  expect(t.save.mock.calls[0]![0].map((a) => a.symbols)).toEqual([['DIS', 'NKE']]);
});
it('a story Alpaca already supplied is not counted twice', () => {
  const alpaca = normalizeArticle({ url: 'https://example.org/a', created_at: start, headline: 'Nike: Signs Deal!' })!;
  const same = normalizeArticle({ url: 'https://finnhub.io/api/news?id=9', created_at: start, headline: 'Nike signs deal', symbols: ['NKE'] }, 'finnhub')!;
  expect(newFinnhubArticles([same], [alpaca])).toEqual([]);
});
it('a repeat run saves nothing new', () => {
  const a = normalizeArticle({ url: 'https://finnhub.io/api/news?id=9', created_at: start, headline: 'News', symbols: ['NKE'] }, 'finnhub')!;
  expect(newFinnhubArticles([a], [a])).toEqual([]);
});
it('keeps the newest ten per company and says the rest were left out', async () => {
  const t = run((u) => json(u.includes('company-news') ? Array.from({ length: 25 }, (_, i) => item(i + 1)) : []), ['NKE']);
  const r = await t.result;
  expect(r).toMatchObject({ status: 'newest_only', trimmed: 15, saved: 10 });
  expect(t.save.mock.calls[0]![0].map((a) => a.title)).toContain('Story 25');
});
it('stops at the first rate refusal but keeps what it already has', async () => {
  const t = run((u) => u.includes('symbol=DIS') ? new Response('', { status: 429 }) : json(u.includes('NKE') ? [item(1)] : []), ['NKE', 'DIS', 'ADBE']);
  const r = await t.result;
  expect(r).toMatchObject({ status: 'http_error', saved: 1, failure_reason: 'Finnhub HTTP 429' });
  expect(t.call).toHaveBeenCalledTimes(3);
});
it('a stock outside the free plan is named without failing the run', async () => {
  const r = await run((u) => u.includes('symbol=DIS') ? new Response('', { status: 403 }) : json([])).result;
  expect(r).toMatchObject({ status: 'complete_response', noAccess: ['DIS'] });
});
it('ignores articles outside the range or without a real date', async () => {
  const r = await run((u) => json(u.includes('company-news') ? [item(1, { datetime: 0 }), item(2, { datetime: at - 864000 })] : []), ['NKE']).result;
  expect(r.saved).toBe(0);
});
