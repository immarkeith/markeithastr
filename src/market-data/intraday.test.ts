import { describe,expect,it } from "vitest";
import { commitIntraday,intradayCutoff,selectIntradayTickers,collectIntraday,requiresIntradayBackfill,type HoldingSnapshot,type VerifiedIntradaySink } from "./intraday";
import type { AlpacaMarketDataClient } from "./alpaca";
import type { IntradayBar } from "./types";
const now = new Date("2026-12-14T15:00:00Z");
const bar:IntradayBar={ticker:"SPY",bar_time:"2026-12-14T14:35:00Z",open:10,high:11,low:9,close:10,volume:5};
const source=(researcher:string,ticker:string):HoldingSnapshot=>({researcher,runKey:`${researcher}:run-1`,asOf:"2026-12-11",holdings:[{ticker,entryDate:"2026-12-10",exitDate:null,status:"open"}]});
describe("universal intraday",()=>{
 it("shares one ticker stream across researchers and excludes closed holdings",()=>{
  const s=source("sports","NKE");s.holdings.push({ticker:"DIS",entryDate:"2026-12-10",exitDate:"2026-12-11",status:"closed"});
  expect(selectIntradayTickers([s,source("byob","NKE")],"2026-12-11")).toEqual(["DIA","NKE","QQQ","SPY"]);
 });
 it("rejects stale historical open positions",()=>{expect(()=>selectIntradayTickers([source("sports","NKE")],"2026-12-14")).toThrow("Stale");});
 it("keeps three calendar months for both resolutions",()=>{
  expect(intradayCutoff(now).toISOString()).toBe("2026-09-14T15:00:00.000Z");
  expect(intradayCutoff(new Date("2026-05-31T15:00:00Z")).toISOString()).toBe("2026-02-28T15:00:00.000Z");
 });
 it("verifies both incoming intervals before isolated pruning",async()=>{
  const calls:string[]=[];
  const sink:VerifiedIntradaySink={writeAndVerify:async(_bars,t)=>{calls.push(`verify:${t}`);return 1;},pruneBefore:async(t,cutoff)=>{calls.push(`prune:${t}:${cutoff}`);return 0;}};
  await commitIntraday(sink,[bar],[bar],now);
  expect(calls).toEqual(["verify:5Min","verify:1Hour","prune:5Min:2026-09-14T15:00:00.000Z","prune:1Hour:2026-09-14T15:00:00.000Z"]);
 });
 it("does not prune either interval when verification fails",async()=>{
  let pruned=false;const sink:VerifiedIntradaySink={writeAndVerify:async(_bars,t)=>{if(t==="1Hour")throw new Error("failed");return 1;},pruneBefore:async()=>{pruned=true;return 0;}};
  await expect(commitIntraday(sink,[bar],[bar],now)).rejects.toThrow("failed");expect(pruned).toBe(false);
 });
 it("does not prune after an empty incoming batch",async()=>{
  let pruned=false;const sink:VerifiedIntradaySink={writeAndVerify:async()=>0,pruneBefore:async()=>{pruned=true;return 0;}};
  await commitIntraday(sink,[],[],now);expect(pruned).toBe(false);
 });
 it("uses the actual exchange session and excludes partial/off-hours bars",async()=>{
  const client={getCalendar:async()=>[{date:"2026-12-11",open:"09:30",close:"16:00"},{date:"2026-12-14",open:"09:30",close:"16:00"}],getIntradayBars:async()=>[bar,{...bar,bar_time:"2026-12-14T14:59:00Z"},{...bar,bar_time:"2026-12-14T12:00:00Z"}]} as unknown as AlpacaMarketDataClient;
  const result=await collectIntraday(client,{now});expect(result.bars5m).toEqual([{...bar,bar_time:new Date(bar.bar_time).toISOString()}]);expect(result.bars1h).toEqual([]);
  expect((await collectIntraday(client,{now:new Date("2026-12-14T22:00:00Z")})).mode).toBe("outside_regular_session");
 });
});

it("automatically fills initial windows and missed completed sessions without mistaking a weekend for a gap",()=>{
 expect(requiresIntradayBackfill(null,null,"2026-12-11")).toBe(true);
 expect(requiresIntradayBackfill("2026-12-10T20:00:00Z","2026-12-11T20:00:00Z","2026-12-11")).toBe(true);
 expect(requiresIntradayBackfill("2026-12-11T20:00:00Z","2026-12-11T20:00:00Z","2026-12-11")).toBe(false);
});
