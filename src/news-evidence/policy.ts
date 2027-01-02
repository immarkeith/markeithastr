import { createHash } from 'node:crypto';
import { easternDate, easternDateTimeToUtc } from '../market-data/calendar.js';
import type { MarketSession } from '../market-data/types.js';
export type Quota = { provider: string; credential_slot: string; observed_at: string; http_status: number | null; request_limit: number | null; reset_seconds: number | null; shared_bucket: string | null; evidence: Record<string, unknown> };
export type Article = { record_key: string; article_key: string; provider: string; source_url: string; title: string; excerpt: string; symbols: string[]; published_at: string; revised_at: string | null };
export const digest = (s: string) => createHash('sha256').update(s).digest('hex'); // Public content only, never credentials.
export function quotaFromProbe(p: { endpoint: string; observed_at?: string; http_status?: number; quota_headers?: Record<string,string> }, observed: string): Quota {
  const provider = p.endpoint.startsWith('alpaca_market') ? 'alpaca_market_data' : p.endpoint.startsWith('alpaca_news') ? 'alpaca_news' : p.endpoint;
  const headers: Record<string,string> = {};
  for (const [k,v] of Object.entries(p.quota_headers ?? {})) if (/^(?:x-)?ratelimit-(?:limit|remaining|reset)$|^retry-after$|^date$/.test(k) && /^[A-Za-z0-9 ,;=:.+/_-]{1,250}$/.test(v)) headers[k]=v;
  const n = Number(headers['x-ratelimit-limit']);
  return { provider, credential_slot: provider.startsWith('alpaca') ? 'ALPACA_LIVE' : provider === 'finnhub' ? 'FINNHUB_API_KEY' : provider.toUpperCase(), observed_at: p.observed_at ?? observed, http_status: p.http_status ?? null, request_limit: Number.isSafeInteger(n)&&n>0?n:null, reset_seconds: null, shared_bucket: provider.startsWith('alpaca')?'alpaca_live':null, evidence:{kind:'observed',headers, reset_status:'unknown_without_repeated_probe'} };
}
export function publishedQuota(p: { provider: string; credential_slot: string; request_limit: number; effective_at: string; source: string; plan?: string; window_seconds?: number }): Quota {
  if (!Number.isSafeInteger(p.request_limit) || p.request_limit <= 0 || !Number.isFinite(Date.parse(p.effective_at)) || !p.source) throw Error('A cited published limit and effective date are required');
  return { provider: p.provider, credential_slot: p.credential_slot, observed_at: p.effective_at, http_status: null, request_limit: p.request_limit, reset_seconds: null, shared_bucket: p.provider.startsWith('alpaca') ? 'alpaca_live' : null, evidence: { kind: 'published', source: p.source, ...(p.plan ? { plan: p.plan } : {}), ...(p.window_seconds ? { window_seconds: p.window_seconds } : {}) } };
}
export function quotaUsable(q: Quota | null, now: Date, provider: string, slot: string, floor: number): boolean {
  // A protected observation does not expire automatically; a new diagnostic or cited publication revises it.
  const published = q?.evidence['kind'] === 'published';
  return !!q && q.provider===provider && q.credential_slot===slot && (q.http_status===200 || published) && q.request_limit!==null && q.request_limit>floor && Number.isFinite(Date.parse(q.observed_at)) && now.getTime()>=Date.parse(q.observed_at);
}
export function verifiedAlpaca(q: Quota | null, now: Date): boolean { return quotaUsable(q,now,'alpaca_news','ALPACA_LIVE',20); }
export function verifiedFinnhub(q: Quota | null, now: Date): boolean { return quotaUsable(q,now,'finnhub','FINNHUB_API_KEY',0); }
/** Wait between Finnhub requests: 90% of the observed limit, and never faster than the published free plan (60 a minute). */
export function finnhubPauseMs(limit: number): number { return Math.ceil(60000/(Math.min(limit,60)*0.9)); }
/** One slice per UTC day, so a busy day cannot use up the whole range and finished days are not pulled again. The last slice ends now, never later. */
export function newsDays(startDate: string, now: Date): { start: string; end: string }[] {
  const out: { start: string; end: string }[] = [];
  for (let t=Date.parse(startDate+'T00:00:00.000Z'); t<=now.getTime(); t+=86400000) out.push({ start: new Date(t).toISOString(), end: new Date(Math.min(t+86399999,now.getTime())).toISOString() });
  return out;
}
export function newsDue(now: Date, sessions: MarketSession[], reconciled: string | null, saturday=false): string | null {
  if (saturday) {
    if(new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',weekday:'short'}).format(now)!=='Sat')return null;
    return sessions.filter(s=>easternDateTimeToUtc(s.date,s.close)<now).at(-1)?.date??null;
  }
  const date=easternDate(now), session=sessions.find(s=>s.date===date);
  return session && reconciled===date && now>=easternDateTimeToUtc(date,'16:30') ? date:null;
}
export function normalizeArticle(row: Record<string,unknown>, provider='alpaca'): Article | null {
  const url=row['url'], published=row['created_at'], revised=row['updated_at'];
  const clean=(v:unknown,n:number)=>typeof v==='string'?v.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim().slice(0,n):'';
  if(typeof url!=='string'||typeof published!=='string'||!Number.isFinite(Date.parse(published)))return null;
  let canonical: URL; try{canonical=new URL(url.replace(/^http:/,'https:'));if(canonical.protocol!=='https:'||canonical.username||canonical.password)return null;}catch{return null;}
  canonical.hash=''; for(const k of [...canonical.searchParams.keys()])if(k.startsWith('utm_'))canonical.searchParams.delete(k);
  const title=clean(row['headline'],500), excerpt=clean(row['summary'],1200); if(!title)return null;
  const symbols=[...new Set(Array.isArray(row['symbols'])?row['symbols'].filter((s):s is string=>typeof s==='string'&&/^[A-Z][A-Z0-9.-]{0,9}$/.test(s)):[])].sort();
  const published_at=new Date(published).toISOString(), revised_at=typeof revised==='string'&&Number.isFinite(Date.parse(revised))?new Date(revised).toISOString():null;
  const article_key=digest(canonical.toString());
  return {article_key,record_key:digest(JSON.stringify([article_key,provider,title,excerpt,symbols,published_at,revised_at])),provider,source_url:canonical.toString(),title,excerpt,symbols,published_at,revised_at};
}
/** December 15, 2026 had 1,987 articles (40 requests), the busiest day measured. */
export const NEWS_REQUESTS_PER_DAY = 80;
export function budgetAllows(requests:number, remaining:number|null):boolean{return requests<NEWS_REQUESTS_PER_DAY&&(remaining===null||remaining>20);}
export function sourceGate(terms:string|null, cap:number|null, effective:string|null):boolean{return !!terms&&cap!==null&&cap>0&&!!effective&&Number.isFinite(Date.parse(effective));}
