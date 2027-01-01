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
  return { provider, credential_slot: provider.startsWith('alpaca') ? 'ALPACA_LIVE' : provider === 'finnhub' ? 'FINNHUB_API_KEY' : provider.toUpperCase(), observed_at: p.observed_at ?? observed, http_status: p.http_status ?? null, request_limit: Number.isSafeInteger(n)&&n>0?n:null, reset_seconds: null, shared_bucket: provider.startsWith('alpaca')?'alpaca_live':null, evidence:{headers, reset_status:'unknown_without_repeated_probe'} };
}
export function verifiedAlpaca(q: Quota | null, now: Date): boolean {
  return !!q && q.provider==='alpaca_news' && q.credential_slot==='ALPACA_LIVE' && q.http_status===200 && q.request_limit!==null && q.request_limit>20 && now.getTime()>=Date.parse(q.observed_at) && now.getTime()-Date.parse(q.observed_at)<30*86400000;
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
  let canonical: URL; try{canonical=new URL(url);if(canonical.protocol!=='https:'||canonical.username||canonical.password)return null;}catch{return null;}
  canonical.hash=''; for(const k of [...canonical.searchParams.keys()])if(k.startsWith('utm_'))canonical.searchParams.delete(k);
  const title=clean(row['headline'],500), excerpt=clean(row['summary'],1200); if(!title)return null;
  const symbols=[...new Set(Array.isArray(row['symbols'])?row['symbols'].filter((s):s is string=>typeof s==='string'&&/^[A-Z][A-Z0-9.-]{0,9}$/.test(s)):[])].sort();
  const published_at=new Date(published).toISOString(), revised_at=typeof revised==='string'&&Number.isFinite(Date.parse(revised))?new Date(revised).toISOString():null;
  const article_key=digest(canonical.toString());
  return {article_key,record_key:digest(JSON.stringify([article_key,provider,title,excerpt,symbols,published_at,revised_at])),provider,source_url:canonical.toString(),title,excerpt,symbols,published_at,revised_at};
}
export function budgetAllows(requests:number, remaining:number|null):boolean{return requests<20&&(remaining===null||remaining>20);}
export function finnhubStatus(keySet:boolean):string{return keySet?'inactive_pending_credential_and_quota_verification':'credential_not_configured';}
export function sourceGate(terms:string|null, cap:number|null, effective:string|null):boolean{return !!terms&&cap!==null&&cap>0&&!!effective&&Number.isFinite(Date.parse(effective));}
