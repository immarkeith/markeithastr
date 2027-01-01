import { readFile } from 'node:fs/promises';
import type { SupabaseClient } from '@supabase/supabase-js';
import { NewsStore } from '../src/news-evidence/store.js';
import { quotaFromProbe } from '../src/news-evidence/policy.js';
async function main(){const file=process.argv[2];if(!file)throw Error('Private diagnostic file required');const report=JSON.parse(await readFile(file,'utf8')) as {observed_at:string;probes:Parameters<typeof quotaFromProbe>[0][]};if(!Array.isArray(report.probes)||!Number.isFinite(Date.parse(report.observed_at)))throw Error('Invalid quota report');
  const rows=report.probes.filter(p=>['alpaca_news','alpaca_market_data','finnhub','thesportsdb','sec_edgar','google_drive'].includes(p.endpoint)).map(p=>quotaFromProbe(p,report.observed_at));
  // Repeated checks can establish reset behavior, without deriving anything from credentials.
  const a=report.probes.find(p=>p.endpoint==='alpaca_news'),b=report.probes.find(p=>p.endpoint==='alpaca_news_after_65s');
  const ra=Number(a?.quota_headers?.['x-ratelimit-remaining']),rb=Number(b?.quota_headers?.['x-ratelimit-remaining']);
  if(a?.http_status===200&&b?.http_status===200&&a.observed_at&&b.observed_at&&Date.parse(b.observed_at)-Date.parse(a.observed_at)>=65000&&Number.isFinite(ra)&&rb>=ra)for(const q of rows.filter(q=>q.provider.startsWith('alpaca')))q.evidence['reset_status']='reset_observed_after_65_seconds';
  const db=(await import('../src/integrations/supabase/client.server.js')).supabaseAdmin as unknown as SupabaseClient;await new NewsStore(db).saveQuotas(rows);console.log('Private quota observations saved. Missing limits remain unknown. Finnhub remains inactive.');}
main().catch(()=>{console.error('::error::Quota inventory import failed; no credentials printed.');process.exitCode=1;});
