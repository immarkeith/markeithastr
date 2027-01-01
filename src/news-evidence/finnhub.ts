import { normalizeArticle } from './policy.js';
import type { Article } from './policy.js';
import type { NewsResult } from './collect.js';

/** Newest articles kept per company in one run; large companies publish hundreds, which the free database cannot hold. */
export const FINNHUB_PER_COMPANY = 10;
export type FinnhubResult = NewsResult & { companies: number; trimmed: number; noAccess: string[] };

function fromFinnhub(row: Record<string, unknown>, symbols: string[]): Article | null {
  const at = row['datetime'];
  if (typeof at !== 'number' || !Number.isFinite(at) || at <= 0) return null; // Never invent a publication time.
  return normalizeArticle({ url: row['url'], headline: row['headline'], summary: row['summary'], created_at: new Date(at * 1000).toISOString(), symbols }, 'finnhub');
}
const titleKey = (title: string) => title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** One record per article across companies; skips stories Alpaca already supplied, so no story counts twice. */
export function newFinnhubArticles(found: Article[], saved: Article[]): Article[] {
  const fromAlpaca = new Set(saved.filter((a) => a.provider === 'alpaca').map((a) => titleKey(a.title)));
  const symbols = new Map<string, Set<string>>(), known = new Map<string, Article>(), fresh = new Map<string, Article>();
  for (const a of saved) if (a.provider === 'finnhub') {
    known.set(a.article_key, a);
    symbols.set(a.article_key, new Set([...(symbols.get(a.article_key) ?? []), ...a.symbols]));
  }
  for (const a of found) {
    if (fromAlpaca.has(titleKey(a.title))) continue;
    const all = symbols.get(a.article_key) ?? new Set<string>();
    const adds = a.symbols.some((s) => !all.has(s)), prior = known.get(a.article_key);
    a.symbols.forEach((s) => all.add(s));
    symbols.set(a.article_key, all);
    if (fresh.has(a.article_key) || adds || !prior || prior.title !== a.title || prior.excerpt !== a.excerpt) fresh.set(a.article_key, a);
  }
  return [...fresh.values()].flatMap((a) => normalizeArticle({ url: a.source_url, headline: a.title, summary: a.excerpt, created_at: a.published_at, symbols: [...symbols.get(a.article_key)!] }, 'finnhub') ?? []);
}

/** General market news once, then company news for each listed stock. Stops at a refusal; never retries it. */
export async function collectFinnhub(options: {
  start: string; end: string; tickers: string[]; key: string; pauseMs: number;
  saved: () => Promise<Article[]>; save: (a: Article[]) => Promise<number>; call?: typeof fetch;
}): Promise<FinnhubResult> {
  const { start, end, key, pauseMs, call = fetch } = options;
  const result: FinnhubResult = { status: 'complete_response', requests: 0, received: 0, saved: 0, failure_reason: null, companies: 0, trimmed: 0, noAccess: [] };
  const found: Article[] = [];
  let failed = 0;
  for (const ticker of ['', ...new Set(options.tickers)]) {
    if (result.requests && pauseMs) await new Promise((done) => setTimeout(done, pauseMs));
    const query = ticker ? 'company-news?' + new URLSearchParams({ symbol: ticker, from: start.slice(0, 10), to: end.slice(0, 10) }).toString() : 'news?category=general';
    result.requests++;
    try {
      const r = await call('https://finnhub.io/api/v1/' + query, { headers: { 'X-Finnhub-Token': key }, redirect: 'error', signal: AbortSignal.timeout(25000) });
      if (r.status === 401 || r.status === 429) { result.status = 'http_error'; result.failure_reason = `Finnhub HTTP ${r.status}`; break; }
      if (r.status === 403 && ticker) { result.noAccess.push(ticker); continue; } // Outside the free plan: reported, not a failure.
      if (!r.ok) throw Error(`HTTP ${r.status}`);
      const body: unknown = await r.json();
      if (!Array.isArray(body)) throw Error('Invalid response');
      result.received += body.length;
      const articles = (body as Record<string, unknown>[]).flatMap((row) => fromFinnhub(row, ticker ? [ticker] : []) ?? [])
        .filter((a) => a.published_at >= start && a.published_at <= end).sort((a, b) => b.published_at.localeCompare(a.published_at));
      const kept = ticker ? articles.slice(0, FINNHUB_PER_COMPANY) : articles;
      result.trimmed += articles.length - kept.length;
      found.push(...kept);
      if (ticker) result.companies++;
    } catch {
      // One unreachable company must not lose the rest, but an outage should not be hammered.
      if (++failed >= 5) break;
    }
  }
  if (failed && result.status === 'complete_response') { result.status = 'partial'; result.failure_reason = `${failed} Finnhub request(s) failed`; }
  if (options.tickers.length && !result.companies && result.status === 'complete_response') { result.status = 'http_error'; result.failure_reason = 'Finnhub allowed no company news'; }
  if (result.status === 'complete_response' && result.trimmed) result.status = 'newest_only';
  try { result.saved = await options.save(newFinnhubArticles(found, await options.saved())); }
  catch { result.status = 'failed'; result.failure_reason = 'Finnhub evidence save failed'; }
  return result;
}
