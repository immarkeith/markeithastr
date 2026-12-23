import { describe, expect, it, vi } from 'vitest';
import { recordCollection, canPublishIntradayStatus } from './collection-status.js';
import type { supabaseAdmin } from '../integrations/supabase/client.server.js';
import type { AlpacaMarketDataClient } from './alpaca.js';
describe('successful collection summaries',()=>{
 it('records actual completion and deduplicated session counts without summing overlapping runs',async()=>{
  const upsert=vi.fn().mockResolvedValue({error:null});
  const db={from:vi.fn(()=>({upsert}))} as unknown as typeof supabaseAdmin;
  const client={getCalendar:vi.fn().mockResolvedValue([{date:'2026-12-18',open:'09:30',close:'16:00'}])} as unknown as AlpacaMarketDataClient;
  const summary={source:'intraday' as const,completed_at:'2026-12-18T21:02:11Z',session_date:'2026-12-18',bars_pulled:52979,bars_qualified:39878,scanned_stocks:2666,qualified_stocks:1779};
  await recordCollection(db,client,summary);await recordCollection(db,client,summary);
  expect(upsert).toHaveBeenLastCalledWith({...summary,sessions:[{date:'2026-12-18',open:'09:30',close:'16:00'}]},{onConflict:'source'});
 });
 it('does not publish a success if calendar retrieval fails',async()=>{
  const from=vi.fn();const db={from} as unknown as typeof supabaseAdmin;
  const client={getCalendar:vi.fn().mockRejectedValue(new Error('provider unavailable'))} as unknown as AlpacaMarketDataClient;
  await expect(recordCollection(db,client,{source:'daily',completed_at:'2026-12-18T22:34:00Z',session_date:'2026-12-18',bars_pulled:null,bars_qualified:null,scanned_stocks:null,qualified_stocks:null})).rejects.toThrow('provider unavailable');expect(from).not.toHaveBeenCalled();
 });
});

describe('whole-market publication gate',()=>{
 const full={backfill:false,mode:'completed_interval_collection',barCount:50000,sessionDate:'2026-12-18',universeWarning:null};
 it('publishes verified full-market session totals',()=>{expect(canPublishIntradayStatus(full)).toBe(true);});
 it('never replaces full-market totals with an unreadable or empty-list fallback',()=>{expect(canPublishIntradayStatus({...full,universeWarning:'Screening list unreadable',barCount:1000})).toBe(false);expect(canPublishIntradayStatus({...full,universeWarning:'Screening list is empty'})).toBe(false);});
 it('excludes historical, maintenance and empty collection runs',()=>{expect(canPublishIntradayStatus({...full,backfill:true})).toBe(false);expect(canPublishIntradayStatus({...full,mode:'outside_regular_session'})).toBe(false);expect(canPublishIntradayStatus({...full,barCount:0})).toBe(false);});
});
