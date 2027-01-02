import type { SupabaseClient } from '@supabase/supabase-js';
import type { Article, Quota } from './policy.js';
import type { QueueCheckpoint } from './queue.js';
import type { Filing } from './sec.js';
import type { ScheduleRecord } from './sports-schedule.js';
export class NewsStore {
  constructor(private db:SupabaseClient){}
  async headroom(bytes:number){const r=await this.db.rpc('sports_storage_report');const used=Number(r.data?.database_bytes);if(r.error||!Number.isFinite(used)||used+bytes>=430000000)throw Error('News storage held: free-tier headroom unavailable');}
  async quota(provider='alpaca_news',slot='ALPACA_LIVE'):Promise<Quota|null>{const r=await this.db.from('api_quota_observations').select('*').eq('provider',provider).eq('credential_slot',slot).order('observed_at',{ascending:false}).limit(1);if(r.error)throw Error('Quota inventory unavailable');return r.data?.[0]??null;}
  async saveQuotas(rows:Quota[]){await this.headroom(rows.length*2048);const r=await this.db.from('api_quota_observations').insert(rows);if(r.error)throw Error('Quota inventory save failed');}
  /** Inserts only revisions not already saved; existing rows, and their first-seen time, are never touched. */
  async saveArticles(rows:Article[]):Promise<number>{
    const unique=[...new Map(rows.map(r=>[r.record_key,r])).values()];let saved=0;
    for(let i=0;i<unique.length;i+=200){const chunk=unique.slice(i,i+200);await this.headroom(chunk.length*4096);
      const r=await this.db.from('shared_news_articles').upsert(chunk,{onConflict:'record_key',ignoreDuplicates:true}).select('record_key');
      if(r.error)throw Error('Shared news save failed');saved+=r.data?.length??0;}
    return saved;
  }
  async articles(start:string,end:string):Promise<(Article & {first_seen_at:string})[]>{const out:(Article & {first_seen_at:string})[]=[];let cursor='';for(;;){let q=this.db.from('shared_news_articles').select('*').gte('published_at',start).lte('published_at',end).order('record_key').limit(500);if(cursor)q=q.gt('record_key',cursor);const r=await q;if(r.error)throw Error('Shared news evidence unavailable');if(!r.data?.length)break;out.push(...r.data);cursor=r.data.at(-1).record_key;}return out;}
  async complete(start:string,end:string,provider='alpaca',statuses=['complete_response']):Promise<boolean>{
    let through=Date.parse(start)-1,cursor='';const ranges:[number,number][]=[];
    for(;;){let q=this.db.from('shared_news_runs').select('id,start_at,end_at').eq('provider',provider).in('status',statuses).lte('start_at',end).gte('end_at',start).order('id').limit(500);if(cursor)q=q.gt('id',cursor);const r=await q;if(r.error)throw Error('News run history unavailable');
      // Collect just the interval metadata, not article content; pagination handles the API row cap.
      for(const row of r.data??[])ranges.push([Date.parse(row.start_at),Date.parse(row.end_at)]);
      const last=r.data?.at(-1);if(!last)break;cursor=last.id;
    }
    ranges.sort((a,b)=>a[0]-b[0]);for(const [a,b] of ranges){if(a>through+1)break;through=Math.max(through,b);if(through>=Date.parse(end))return true;}return false;
  }
  async run(row:Record<string,unknown>){await this.headroom(2048);const r=await this.db.from('shared_news_runs').insert(row);if(r.error)throw Error('News run report save failed');}
  async queueState(provider='finnhub'):Promise<QueueCheckpoint|null>{const r=await this.db.from('research_queue_states').select('state').eq('provider',provider).order('created_at',{ascending:false}).order('id',{ascending:false}).limit(1);if(r.error)throw Error('Research queue checkpoint unavailable');const state=r.data?.[0]?.state;return state?state as QueueCheckpoint:null;}
  async saveQueueState(provider:string,asOf:string,state:QueueCheckpoint){await this.headroom(Math.max(2048,JSON.stringify(state).length));const r=await this.db.from('research_queue_states').insert({provider,as_of:asOf,state});if(r.error)throw Error('Research queue checkpoint save failed');}
  /** Adds only records not already saved; an existing record, and its first-seen time, is never touched. */
  private async add(table:string,key:string,rows:object[],bytes:number):Promise<number>{let saved=0;
    for(let i=0;i<rows.length;i+=200){const chunk=rows.slice(i,i+200);await this.headroom(chunk.length*bytes);
      const r=await this.db.from(table).upsert(chunk,{onConflict:key,ignoreDuplicates:true}).select(key);
      if(r.error)throw Error(`${table} save failed`);saved+=r.data?.length??0;}
    return saved;
  }
  async saveFilings(rows:Filing[]){return this.add('sec_filings','accession_number,cik',rows,1024);}
  async saveSchedule(rows:ScheduleRecord[]){return this.add('sports_schedule_evidence','record_key',rows,1024);}
}
