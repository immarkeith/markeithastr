import {describe,it,expect} from 'vitest';
import {marketSchedule,sessionInstant,collectionMetrics,statusFromRows,liveRequest} from './market-model.js';
const sessions=[{date:'2026-12-18',open:'09:30',close:'16:00'},{date:'2026-12-21',open:'09:30',close:'16:00'},{date:'2026-12-24',open:'09:30',close:'13:00'},{date:'2026-12-28',open:'09:30',close:'16:00'}];
describe('exchange-aware banner schedule',()=>{
 it('skips weekends and schedules the first completed interval',()=>{expect(marketSchedule(sessions,new Date('2026-12-20T13:12:00Z')).next).toBe(Date.parse('2026-12-21T14:45:00Z'));});
 it('reports open and the next fifteen-minute boundary',()=>{const s=marketSchedule(sessions,new Date('2026-12-21T15:02:00Z'));expect(s.status).toBe('Market open');expect(s.next).toBe(Date.parse('2026-12-21T15:15:00Z'));});
 it('respects early close while keeping the scheduled post-close verification',()=>{const s=marketSchedule(sessions,new Date('2026-12-24T18:01:00Z'));expect(s.status).toBe('Market closed');expect(s.next).toBe(Date.parse('2026-12-24T18:15:00Z'));expect(s.kind).toBe('Post-close verification');});
 it('moves to daily collection after the post-close window',()=>{expect(marketSchedule(sessions,new Date('2026-12-24T18:46:00Z')).next).toBe(Date.parse('2026-12-24T21:30:00Z'));});
 it('keeps normal-session post-close jobs',()=>{expect(marketSchedule(sessions,new Date('2026-12-18T21:01:00Z')).next).toBe(Date.parse('2026-12-18T21:15:00Z'));});
 it('skips a holiday rather than guessing weekdays',()=>{expect(marketSchedule(sessions,new Date('2026-12-25T15:00:00Z')).next).toBe(Date.parse('2026-12-28T14:45:00Z'));});
 it('shows unknown beyond confirmed coverage',()=>{expect(marketSchedule(sessions,new Date('2027-01-04T15:00:00Z')).next).toBeNull();});
 it('handles Eastern daylight saving',()=>{expect(sessionInstant('2026-07-06','09:30')).toBe(Date.parse('2026-07-06T13:30:00Z'));});
 it('chooses the next daily backup after the primary',()=>{expect(marketSchedule(sessions,new Date('2026-12-18T22:00:00Z')).next).toBe(Date.parse('2026-12-18T22:30:00Z'));});
});
describe('honest collection metrics',()=>{
 it('keeps intraday totals separate from a later daily pull',()=>{const intraday={source:'intraday',completed_at:'2026-12-18T21:02:00Z',bars_pulled:52979,bars_qualified:39878};const daily={source:'daily',completed_at:'2026-12-18T22:34:00Z',bars_pulled:null};const result=collectionMetrics([daily,intraday]);expect(result.last).toBe(daily.completed_at);expect(result.intraday.bars_pulled).toBe(52979);expect(result.intraday.bars_qualified).toBe(39878);});
 it('does not infer a last pull from bar timestamps or estimates',()=>{expect(collectionMetrics([])).toEqual({last:null,intraday:null});});
});

describe('direct live collection summary',()=>{
 const rows=[{source:'daily',completed_at:'2026-12-22T22:41:00+00:00',session_date:'2026-12-22',bars_pulled:null,bars_qualified:null,sessions:[{date:'2026-12-23',open:'09:30',close:'16:00'}]},{source:'intraday',completed_at:'2026-12-22T21:03:00+00:00',session_date:'2026-12-22',bars_pulled:52979,bars_qualified:39878,sessions:[{date:'2026-12-22',open:'09:30',close:'16:00'}]}];
 it('uses the newest row calendar and keeps real counts',()=>{const feed=statusFromRows(rows,new Date('2026-12-22T23:00:00Z'));expect(feed.sessions).toEqual([{date:'2026-12-23',open:'09:30',close:'16:00'}]);expect(collectionMetrics(feed.collections).intraday.bars_pulled).toBe(52979);expect(feed.collections[0].sessions).toBeUndefined();});
 it('rejects anything that is not a list of rows',()=>{expect(()=>statusFromRows({message:'denied'})).toThrow();});
 it('stays off until public details are filled in and refuses private keys',()=>{expect(liveRequest({url:'',publishableKey:''})).toBeNull();expect(liveRequest({url:'https://abc.supabase.co',publishableKey:'sb_secret_x'})).toBeNull();expect(liveRequest({url:'http://evil.example',publishableKey:'k'})).toBeNull();expect(liveRequest({url:'https://abc.supabase.co/',publishableKey:'sb_publishable_x'}).url).toContain('https://abc.supabase.co/rest/v1/collection_status?select=');});
});
