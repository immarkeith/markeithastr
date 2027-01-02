import {it,expect,vi} from 'vitest';
import type {SupabaseClient} from '@supabase/supabase-js';
import {NewsStore} from './store.js';
import {normalizeArticle} from './policy.js';
it('saved duplicate revisions do not insert again or rewrite first-seen',async()=>{
 const saved=new Set<string>();const upsert=vi.fn((rows:{record_key:string}[],options:unknown)=>{expect(options).toEqual({onConflict:'record_key',ignoreDuplicates:true});const fresh=rows.filter(r=>!saved.has(r.record_key));fresh.forEach(r=>saved.add(r.record_key));return {select:async()=>({data:fresh,error:null})};});
 const db={rpc:vi.fn(async()=>({data:{database_bytes:100},error:null})),from:vi.fn(()=>({upsert}))} as unknown as SupabaseClient;
 const store=new NewsStore(db),a=normalizeArticle({url:'https://example.org/news',created_at:'2026-12-31T18:00:00Z',headline:'News'})!;
 expect(await store.saveArticles([a])).toBe(1);expect(await store.saveArticles([a])).toBe(0);expect(saved.size).toBe(1);
});
it('adjacent successful run ranges verify a larger shared interval',async()=>{
 let page=0;const query:{[key:string]:unknown}={};for(const name of ['select','eq','in','lte','gte','order','limit','gt'])query[name]=()=>query;
 query['then']=(resolve:(r:unknown)=>void)=>resolve({data:page++===0?[{id:'1',start_at:'2026-12-30T00:00:00.000Z',end_at:'2026-12-30T23:59:59.999Z'},{id:'2',start_at:'2026-12-31T00:00:00.000Z',end_at:'2026-12-31T23:59:59.999Z'}]:[],error:null});
 const db={from:()=>query} as unknown as SupabaseClient;
 expect(await new NewsStore(db).complete('2026-12-30T00:00:00.000Z','2026-12-31T23:59:59.999Z')).toBe(true);
});
it('a missing session between successful news runs stays unconfirmed',async()=>{
 let page=0;const query:{[key:string]:unknown}={};for(const name of ['select','eq','in','lte','gte','order','limit','gt'])query[name]=()=>query;
 query['then']=(resolve:(r:unknown)=>void)=>resolve({data:page++===0?[{id:'1',start_at:'2026-12-29T00:00:00.000Z',end_at:'2026-12-29T23:59:59.999Z'},{id:'2',start_at:'2026-12-31T00:00:00.000Z',end_at:'2026-12-31T23:59:59.999Z'}]:[],error:null});
 expect(await new NewsStore({from:()=>query} as unknown as SupabaseClient).complete('2026-12-29T00:00:00.000Z','2026-12-31T23:59:59.999Z')).toBe(false);
});

it('appends and reads the private ranked-queue checkpoint',async()=>{
 const inserted:Record<string,unknown>[]=[];const state={version:'research-queue-v1',lanes:{}};
 const query:{[key:string]:unknown}={};for(const name of ['select','eq','order','limit'])query[name]=()=>query;
 query['then']=(resolve:(r:unknown)=>void)=>resolve({data:[{state}],error:null});
 const db={rpc:async()=>({data:{database_bytes:100},error:null}),from:()=>({...query,insert:(row:Record<string,unknown>)=>{inserted.push(row);return {error:null};}})} as unknown as SupabaseClient;
 const store=new NewsStore(db);expect(await store.queueState()).toEqual(state);
 await store.saveQueueState('finnhub','2027-01-01',state);
 expect(inserted[0]).toMatchObject({provider:'finnhub',as_of:'2027-01-01',state});
});
