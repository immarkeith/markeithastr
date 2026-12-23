import { describe,expect,it } from "vitest";
import { SupabaseMarketDataStore } from "./supabase-store.js";
import type { supabaseAdmin } from "../integrations/supabase/client.server.js";
import type { DailyBar } from "./types.js";
const bar:DailyBar={ticker:"SPY",bar_date:"2026-12-11",open:10,high:12,low:9,close:11,volume:100};
function fixture(rows:DailyBar[],databaseBytes=100){
 let writes=0;
 const query={in:()=>query,gte:()=>query,lte:()=>query,order:()=>query,range:async()=>({data:rows,error:null})};
 const db={rpc:async()=>({data:{database_bytes:databaseBytes},error:null}),from:()=>({upsert:async()=>{writes++;return {error:null};},select:()=>query})};
 return {store:new SupabaseMarketDataStore(db as unknown as typeof supabaseAdmin),writes:()=>writes};
}
describe("daily price commit safety",()=>{
 it("requires exact saved OHLCV readback",async()=>{const f=fixture([bar]);await f.store.upsertBars([bar]);expect(f.writes()).toBe(1);});
 it("rejects missing or changed readback",async()=>{await expect(fixture([]).store.upsertBars([bar])).rejects.toThrow("verification mismatch");await expect(fixture([{...bar,close:12}]).store.upsertBars([bar])).rejects.toThrow("verification mismatch");});
 it("pauses before writing when the free storage budget is full",async()=>{const f=fixture([],500000000);await expect(f.store.upsertBars([bar])).rejects.toThrow("storage budget reached");expect(f.writes()).toBe(0);});
});
