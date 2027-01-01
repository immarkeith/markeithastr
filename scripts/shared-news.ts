import { appendFile } from 'node:fs/promises';
import { NewsStore } from '../src/news-evidence/store.js';
import { finnhubStatus, newsDue, verifiedAlpaca } from '../src/news-evidence/policy.js';
import { collectNews } from '../src/news-evidence/collect.js';
import { easternDate, easternDateTimeToUtc, addUtcDays } from '../src/market-data/calendar.js';
import { AlpacaMarketDataClient } from '../src/market-data/alpaca.js';
import { readSummary } from '../src/market-data/sip-market.js';
import { openSipFiles } from '../src/market-data/sip-files.js';
import type { SupabaseClient } from '@supabase/supabase-js';
async function main(){
  const now=new Date(), today=easternDate(now), saturday=process.argv.includes('--saturday');
  if(!saturday && now<easternDateTimeToUtc(today,'16:30')){console.log('News held until after 4:30 PM Eastern.');return;}
  const db=(await import('../src/integrations/supabase/client.server.js')).supabaseAdmin as unknown as SupabaseClient,store=new NewsStore(db);
  const key=process.env['ALPACA_LIVE_KEY_ID'],secret=process.env['ALPACA_LIVE_SECRET_KEY'];if(!key||!secret)throw Error('Alpaca News credentials not configured');
  // Calendar precedes news; never infer holidays from weekdays. No news provider calls before all gates pass.
  const client=new AlpacaMarketDataClient({keyId:key,secretKey:secret});const sessions=await client.getCalendar(addUtcDays(today,-10),today);
  const date=saturday?sessions.at(-1)?.date:today;const files=await openSipFiles(db,{create:false});const reconciled=date&&await readSummary(files,date)?date:null;
  const due=newsDue(now,sessions,reconciled,saturday);if(!due||!reconciled){console.log('News held: successful reconciled session required, after 4:30 PM Eastern (or Saturday lookback).');return;}
  const start=addUtcDays(due,saturday?-7:-1)+'T00:00:00.000Z',end=due+'T23:59:59.999Z';
  if(await store.complete(start,end)){console.log('Shared news already collected and verified for this range.');return;}
  if(!verifiedAlpaca(await store.quota(),now))throw Error('Alpaca News held: run the private API quota diagnostic first');
  const result=await collectNews(start,end,{'APCA-API-KEY-ID':key,'APCA-API-SECRET-KEY':secret},rows=>store.saveArticles(rows));
  await store.run({provider:'alpaca',start_at:start,end_at:end,...result});
  const summary=`### Shared news evidence\nAlpaca: ${result.status}; requests ${result.requests}; articles received ${result.received}; new revisions ${result.saved}.${result.failure_reason ? ` Reason: ${result.failure_reason}.` : ''}\nFinnhub: ${finnhubStatus(!!process.env['FINNHUB_API_KEY'])}.\nAll seven departments use the same saved evidence; no trading rules changed.\n`;
  console.log(summary);if(process.env['GITHUB_STEP_SUMMARY'])await appendFile(process.env['GITHUB_STEP_SUMMARY'],summary);
  if(result.status!=='complete_response')process.exitCode=1;
}
main().catch(()=>{console.error('::error::Shared news failed or was held by an evidence gate; prices are unaffected.');process.exitCode=1;});
