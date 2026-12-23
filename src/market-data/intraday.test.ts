import { describe,expect,it } from "vitest";
import { ageIntraday,commitIntraday,consolidationBoundary,intradayCutoff,selectIntradayTickers,collectIntraday,auditCoverage,requiresIntradayBackfill,toHourlyBars,type HoldingSnapshot,type IntradayRetentionStore } from "./intraday.js";
import type { AlpacaMarketDataClient } from "./alpaca.js";
import { barKey,type IntradayBar,type IntradayTimeframe } from "./types.js";
const now = new Date("2026-12-14T15:00:00Z");
const bar:IntradayBar={ticker:"SPY",bar_time:"2026-12-14T14:30:00Z",open:10,high:11,low:9,close:10,volume:5};
const source=(researcher:string,ticker:string):HoldingSnapshot=>({researcher,runKey:`${researcher}:run-1`,asOf:"2026-12-11",holdings:[{ticker,entryDate:"2026-12-10",exitDate:null,status:"open"}]});
/** In-memory store with the same contract as the database store. */
function memory(five:IntradayBar[]=[],hour:IntradayBar[]=[],daily:string[]=[]){
 const rows:Record<IntradayTimeframe,IntradayBar[]>={"5Min":[...five],"15Min":[],"1Hour":[...hour]};const log:string[]=[];
 const store:IntradayRetentionStore={
  writeAndVerify:async(bars,t)=>{log.push(`write:${t}:${bars.length}`);for(const b of bars){rows[t]=rows[t].filter((r)=>!(r.ticker===b.ticker&&r.bar_time===b.bar_time));rows[t].push(b);}return bars.length;},
  readBefore:async(t,before)=>rows[t].filter((r)=>r.bar_time<before),
  deleteRange:async(t,start,end,tickers)=>{const keep=rows[t].filter((r)=>!(r.bar_time<end&&(!start||r.bar_time>=start)&&(!tickers||tickers.includes(r.ticker))));const n=rows[t].length-keep.length;rows[t]=keep;log.push(`delete:${t}:${n}`);return n;},
  dailyKeys:async()=>new Set(daily),
 };
 return {store,rows,log};
}
/** Twelve five-minute bars 13:00–13:55 on the given UTC day. */
const hourOf=(day:string,ticker="SPY"):IntradayBar[]=>Array.from({length:12},(_,i)=>({ticker,bar_time:`${day}T13:${String(i*5).padStart(2,"0")}:00.000Z`,open:100+i,high:101+i,low:99+i,close:100.5+i,volume:10}));
describe("universal intraday",()=>{
 it("shares one ticker stream across researchers and excludes closed holdings",()=>{
  const s=source("sports","NKE");s.holdings.push({ticker:"DIS",entryDate:"2026-12-10",exitDate:"2026-12-11",status:"closed"});
  expect(selectIntradayTickers([s,source("byob","NKE")],"2026-12-11")).toEqual(["DIA","NKE","QQQ","SPY"]);
 });
 it("rejects stale historical open positions",()=>{expect(()=>selectIntradayTickers([source("sports","NKE")],"2026-12-14")).toThrow("Stale");});
 it("keeps five-minute bars for 90 days and ages only whole hours",()=>{
  expect(intradayCutoff(now).toISOString()).toBe("2026-09-15T15:00:00.000Z");
  expect(consolidationBoundary(new Date("2026-12-14T15:05:00Z")).toISOString()).toBe("2026-09-15T15:00:00.000Z");
  expect(consolidationBoundary(new Date("2026-12-14T15:59:59Z")).toISOString()).toBe("2026-09-15T15:00:00.000Z");
  expect(consolidationBoundary(new Date("2026-12-14T16:00:00Z")).toISOString()).toBe("2026-09-15T16:00:00.000Z");
 });
 it("pulls fifteen-minute bars only, within the actual exchange session",async()=>{
  const frames:string[]=[];
  const client={getCalendar:async()=>[{date:"2026-12-11",open:"09:30",close:"16:00"},{date:"2026-12-14",open:"09:30",close:"16:00"}],getIntradayBars:async(_t:string[],frame:string)=>{frames.push(frame);return [bar,{...bar,bar_time:"2026-12-14T14:50:00Z"},{...bar,bar_time:"2026-12-14T12:00:00Z"}];}} as unknown as AlpacaMarketDataClient;
  const result=await collectIntraday(client,{now});expect(result.bars).toEqual([{...bar,bar_time:new Date(bar.bar_time).toISOString()}]);
  expect(frames).toEqual(["15Min"]);
  expect((await collectIntraday(client,{now:new Date("2026-12-14T22:00:00Z")})).mode).toBe("outside_regular_session");
  // The final bar of the day is only complete at the close, so runs shortly after it still collect.
  expect((await collectIntraday(client,{now:new Date("2026-12-14T21:15:00Z")})).sessionClosed).toBe(true);
 });
 it("checks a named earlier session instead of the latest, and only with the after-close check",async()=>{
  const windows:string[]=[];
  const client={getCalendar:async()=>[{date:"2026-12-11",open:"09:30",close:"16:00"},{date:"2026-12-14",open:"09:30",close:"16:00"}],getIntradayBars:async(_t:string[],_f:string,start:string,end:string)=>{windows.push(`${start}|${end}`);return [];}} as unknown as AlpacaMarketDataClient;
  const result=await collectIntraday(client,{now:new Date("2026-12-14T22:30:00Z"),audit:true,session:"2026-12-11"});
  expect(result.sessionDate).toBe("2026-12-11");expect(windows[0]).toBe("2026-12-11T14:30:00.000Z|2026-12-11T21:00:00.000Z");
  await expect(collectIntraday(client,{now:new Date("2026-12-14T22:30:00Z"),audit:true,session:"2026-12-12"})).rejects.toThrow("No completed session");
  await expect(collectIntraday(client,{now:new Date("2026-12-14T22:30:00Z"),session:"2026-12-11"})).rejects.toThrow("only be requested");
 });
 it("re-pulls the whole finished session after the close without re-scoring stocks",async()=>{
  const windows:string[]=[];
  const client={getCalendar:async()=>[{date:"2026-12-11",open:"09:30",close:"16:00"},{date:"2026-12-14",open:"09:30",close:"16:00"}],getIntradayBars:async(_t:string[],_f:string,start:string,end:string)=>{windows.push(`${start}|${end}`);return [bar,{...bar,ticker:"ZZZ",volume:9e9},{...bar,bar_time:"2026-12-14T20:45:00Z"},{...bar,bar_time:"2026-12-14T21:00:00Z"}];}} as unknown as AlpacaMarketDataClient;
  const universe=[{ticker:"ZZZ",as_of:"2026-12-11",baseline:{prevClose:1,avgVolume20:1,avgDollarVolume20:1,high63:1,close63:1,sma50:1,close5:1,marketRet63:0},retained:false,automatic:false,reasons:[],first_qualified:null,last_qualified:null}];
  const result=await collectIntraday(client,{now:new Date("2026-12-14T22:30:00Z"),audit:true,universe});
  expect(result.mode).toBe("completed_interval_collection");expect(result.sessionDate).toBe("2026-12-14");
  expect(windows).toEqual(["2026-12-14T14:30:00.000Z|2026-12-14T21:00:00.000Z"]);
  expect(result.bars.map((b)=>b.bar_time).sort()).toEqual(["2026-12-14T14:30:00.000Z","2026-12-14T14:30:00.000Z","2026-12-14T20:45:00.000Z"]);
  expect(result.qualified.has("ZZZ")).toBe(false);
  await expect(collectIntraday(client,{now:new Date("2026-12-14T22:30:00Z"),audit:true,backfill:true})).rejects.toThrow("cannot run together");
 });
 it("requires all 26 intervals and every retained bar stored before a day is complete",()=>{
  const open="2026-12-14T14:30:00.000Z",close="2026-12-14T21:00:00.000Z";
  const day=Array.from({length:26},(_,i)=>({...bar,bar_time:new Date(Date.parse(open)+i*900000).toISOString()}));
  const stored=new Set(day.map((b)=>`SPY|${b.bar_time}`));
  expect(auditCoverage(open,close,day,day,stored)).toMatchObject({expectedIntervals:26,coveredIntervals:26,unsavedBars:0,complete:true});
  expect(auditCoverage(open,close,day.slice(1),day.slice(1),stored)).toMatchObject({coveredIntervals:25,missingIntervals:[open],complete:false});
  stored.delete(`SPY|${day[5]!.bar_time}`);
  expect(auditCoverage(open,close,day,day,stored)).toMatchObject({coveredIntervals:26,unsavedBars:1,complete:false});
  expect(auditCoverage("2026-12-24T14:30:00.000Z","2026-12-24T18:00:00.000Z",[],[],new Set()).expectedIntervals).toBe(14);
 });
 it("keeps collecting the market ETFs when the holdings list is out of date",async()=>{
  const client={getCalendar:async()=>[{date:"2026-12-11",open:"09:30",close:"16:00"},{date:"2026-12-14",open:"09:30",close:"16:00"}],getIntradayBars:async()=>[bar]} as unknown as AlpacaMarketDataClient;
  const stale={...source("sports","NKE"),asOf:"2026-12-08"};
  await expect(collectIntraday(client,{now,snapshots:[stale]})).rejects.toThrow("Stale");
  const healed=await collectIntraday(client,{now,snapshots:[stale],fallbackToCore:true});
  expect(healed.tickers).toEqual(["DIA","QQQ","SPY"]);expect(healed.holdingsWarning).toContain("Stale");expect(healed.bars).toHaveLength(1);
 });
});

describe("progressive ageing",()=>{
 it("builds one hourly bar from the twelve five-minute bars of an hour",()=>{
  expect(toHourlyBars(hourOf("2026-09-01"))).toEqual([{ticker:"SPY",bar_time:"2026-09-01T13:00:00.000Z",open:100,high:112,low:99,close:111.5,volume:120}]);
 });
 it("owner example: at 1:05, 90 days later, the 1:00 hour is not yet touched",async()=>{
  const m=memory(hourOf("2026-09-01"));
  const early=await ageIntraday(m.store,new Date("2026-11-30T13:05:00Z"));
  expect(early.consolidated).toBe(0);expect(m.rows["5Min"]).toHaveLength(12);expect(m.rows["1Hour"]).toHaveLength(0);
  await ageIntraday(m.store,new Date("2026-11-30T13:59:59Z"));expect(m.rows["5Min"]).toHaveLength(12);
  const done=await ageIntraday(m.store,new Date("2026-11-30T14:00:00Z"));
  expect(done).toMatchObject({consolidated:12,hourlyWritten:1,deletedDetail:12});
  expect(m.rows["5Min"]).toHaveLength(0);expect(m.rows["1Hour"]).toEqual(toHourlyBars(hourOf("2026-09-01")));
  expect(m.log).toEqual(["write:1Hour:1","delete:5Min:12"]);
 });
 it("keeps the five-minute bars when the hourly bar cannot be verified",async()=>{
  const m=memory(hourOf("2026-09-01"));m.store.writeAndVerify=async()=>{throw new Error("readback mismatch");};
  await expect(ageIntraday(m.store,new Date("2026-12-10T00:00:00Z"))).rejects.toThrow("readback mismatch");
  expect(m.rows["5Min"]).toHaveLength(12);
 });
 it("ages with no new bars, and never ages after a failed write",async()=>{
  const m=memory(hourOf("2026-09-01"));
  expect(await commitIntraday(m.store,[],new Date("2026-12-10T00:00:00Z"))).toMatchObject({verified:0,deletedDetail:12});
  const f=memory(hourOf("2026-09-01"));f.store.writeAndVerify=async()=>{throw new Error("failed");};
  await expect(commitIntraday(f.store,[bar],new Date("2026-12-10T00:00:00Z"))).rejects.toThrow("failed");expect(f.rows["5Min"]).toHaveLength(12);
 });
 it("retires hourly bars at one year only for whole days with a confirmed daily record",async()=>{
  const hours=(ticker:string):IntradayBar[]=>["14","15","20"].map((h)=>({ticker,bar_time:`2025-12-10T${h}:00:00.000Z`,open:1,high:2,low:1,close:2,volume:3}));
  const m=memory([],[...hours("SPY"),...hours("QQQ")],[barKey("SPY","2025-12-10")]);
  // 20:59 UTC on Dec 10, 2026: the 14:00 and 15:00 bars are a year old, the 4 PM Eastern close (21:00 UTC) is not.
  expect((await ageIntraday(m.store,new Date("2026-12-10T20:59:00Z"))).deleted1h).toBe(0);
  const result=await ageIntraday(m.store,new Date("2026-12-10T21:00:00Z"));
  expect(result).toMatchObject({deleted1h:3,hourlyAwaitingDaily:1});
  expect(m.rows["1Hour"].map((r)=>r.ticker)).toEqual(["QQQ","QQQ","QQQ"]);
 });
});

it("automatically fills initial windows and missed completed sessions without mistaking a weekend for a gap",()=>{
 expect(requiresIntradayBackfill(null,"2026-12-11")).toBe(true);
 expect(requiresIntradayBackfill("2026-12-10T20:00:00Z","2026-12-11")).toBe(true);
 expect(requiresIntradayBackfill("2026-12-11T20:00:00Z","2026-12-11")).toBe(false);
});

describe("whole-market fifteen-minute retention",()=>{
 const calendar=[{date:"2026-12-11",open:"09:30",close:"16:00"},{date:"2026-12-14",open:"09:30",close:"16:00"}];
 const quiet={prevClose:10,avgVolume20:1000,avgDollarVolume20:10000,high63:20,close63:10,sma50:10,close5:10,marketRet63:0};
 const row=(ticker:string,retained=false)=>({ticker,as_of:"2026-12-11",baseline:quiet,retained,automatic:false,reasons:[],first_qualified:null,last_qualified:null});
 it("scans every stock each run and returns a late qualifier's earlier bars from the open",async()=>{
  const asked:string[]=[];let start="";
  const client={getCalendar:async()=>calendar,getIntradayBars:async(t:string[],_f:string,s:string)=>{asked.push(...t);start=s;return [
   {ticker:"AAA",bar_time:"2026-12-14T14:30:00Z",open:10,high:10.1,low:9.9,close:10,volume:10},
   {ticker:"AAA",bar_time:"2026-12-14T14:45:00Z",open:10,high:12,low:10,close:12,volume:5000},
   {ticker:"BBB",bar_time:"2026-12-14T14:30:00Z",open:10,high:10,low:9.9,close:9.9,volume:5}];}} as unknown as AlpacaMarketDataClient;
  const result=await collectIntraday(client,{now:new Date("2026-12-14T15:05:00Z"),universe:[row("AAA"),row("BBB")],automatic:{byob:["NVDA"]}});
  expect(asked).toEqual(["AAA","BBB","DIA","NVDA","QQQ","SPY"]);expect(start).toBe("2026-12-14T14:30:00.000Z");
  expect(result.qualified.get("AAA")).toEqual(expect.arrayContaining(["short-term","popular"]));expect(result.qualified.has("BBB")).toBe(false);
  expect(result.qualified.get("NVDA")).toEqual(["byob"]);
  expect(result.bars.filter((b)=>b.ticker==="AAA")).toHaveLength(2);
 });
 it("a backfill pulls only stocks already on the list, never the whole market",async()=>{
  const asked:string[]=[];
  const client={getCalendar:async()=>calendar,getIntradayBars:async(t:string[])=>{asked.push(...t);return [];}} as unknown as AlpacaMarketDataClient;
  await collectIntraday(client,{now,backfill:true,universe:[row("AAA",true),row("BBB")]});
  expect(asked).toEqual(["AAA","DIA","QQQ","SPY"]);
 });
 it("ages fifteen-minute and legacy five-minute bars without double-counting an hour that holds both",async()=>{
  const quarter:IntradayBar[]=[0,15,30,45].map((m,i)=>({ticker:"NKE",bar_time:`2026-09-01T13:${String(m).padStart(2,"0")}:00.000Z`,open:50+i,high:51+i,low:49+i,close:50.5+i,volume:100}));
  const m=memory(hourOf("2026-09-01"));m.rows["15Min"]=[...quarter];
  expect(await ageIntraday(m.store,new Date("2026-12-10T00:00:00Z"))).toMatchObject({consolidated:16,hourlyWritten:2,deletedDetail:16});
  expect(m.rows["1Hour"].find((r)=>r.ticker==="NKE")).toEqual({ticker:"NKE",bar_time:"2026-09-01T13:00:00.000Z",open:50,high:54,low:49,close:53.5,volume:400});
  const clash=memory(hourOf("2026-09-01"));clash.rows["15Min"]=quarter.map((b)=>({...b,ticker:"SPY"}));
  // Both resolutions in one hour: the fifteen-minute bars win, so volume is 400 and not 400 + 120.
  expect(await ageIntraday(clash.store,new Date("2026-12-10T00:00:00Z"))).toMatchObject({consolidated:16,hourlyWritten:1,deletedDetail:16});
  expect(clash.rows["1Hour"]).toEqual([{ticker:"SPY",bar_time:"2026-09-01T13:00:00.000Z",open:50,high:54,low:49,close:53.5,volume:400}]);
 });
});
