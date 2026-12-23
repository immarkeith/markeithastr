import { describe,expect,it } from "vitest";
import { recoverDailyBar } from "./recovery.js";
import type { AlpacaMarketDataClient } from "./alpaca.js";
import type { DailyBar,GapRecord } from "./types.js";
const bar:DailyBar={ticker:"SPY",bar_date:"2026-12-11",open:10,high:12,low:9,close:11,volume:100};
const now=new Date("2026-12-14T15:00:00Z");
function setup(existing:DailyBar[]=[],bars:DailyBar[]=[]){let requests=0;const saved:DailyBar[]=[];const gaps:GapRecord[]=[];return {history:{getBars:async()=>existing},store:{upsertBars:async(b:DailyBar[])=>{saved.push(...b);},upsertGaps:async(g:GapRecord[])=>{gaps.push(...g);}},client:{getCalendar:async()=>[{date:bar.bar_date,open:"09:30",close:"16:00"}],getDailyBars:async()=>{requests++;return bars;}} as unknown as AlpacaMarketDataClient,saved,gaps,requests:()=>requests};}
describe("exact-date recovery",()=>{
 it("does not request prices already in unified history",async()=>{const s=setup([bar]);expect((await recoverDailyBar(s.history,s.store,s.client,bar.ticker,bar.bar_date,[],now)).status).toBe("existing");expect(s.requests()).toBe(0);expect(s.saved).toEqual([]);});
 it("persists recovered prices and flags resolved evidence",async()=>{const s=setup([], [bar]);expect((await recoverDailyBar(s.history,s.store,s.client,bar.ticker,bar.bar_date,[],now)).status).toBe("recovered");expect(s.saved).toEqual([bar]);expect(s.gaps[0]?.status).toBe("resolved");});
 it("tries an explicitly registered alternative after an empty IEX response",async()=>{const s=setup();expect((await recoverDailyBar(s.history,s.store,s.client,bar.ticker,bar.bar_date,[{name:"verified_fixture",getBar:async()=>bar}],now)).source).toBe("verified_fixture");expect(s.saved).toEqual([bar]);});
 it("flags an unavailable price without fabricating an exit or bar",async()=>{const s=setup();const r=await recoverDailyBar(s.history,s.store,s.client,bar.ticker,bar.bar_date,[],now);expect(r.forcedHold).toBe(true);expect(r.bar).toBeNull();expect(s.saved).toEqual([]);expect(s.gaps[0]?.status).toBe("verified_no_bar");});
});

it("does not try another provider or flag a forced hold when a recovered price cannot be saved",async()=>{
 const s=setup([], [bar]);let triedAlternative=false;s.store.upsertBars=async()=>{throw new Error("storage full");};
 await expect(recoverDailyBar(s.history,s.store,s.client,bar.ticker,bar.bar_date,[{name:"alternative",getBar:async()=>{triedAlternative=true;return bar;}}],now)).rejects.toThrow("storage full");
 expect(triedAlternative).toBe(false);expect(s.gaps).toEqual([]);
});
