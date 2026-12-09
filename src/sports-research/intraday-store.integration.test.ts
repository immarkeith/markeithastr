import { describe, expect, it } from "vitest";
import { supabaseAdmin } from "../integrations/supabase/client.server";
import type { IntradayBar } from "../market-data/types";
import { SupabaseIntradayStore } from "./intraday-store";

const hasCredentials = Boolean(process.env["SUPABASE_URL"] && process.env["SUPABASE_SERVICE_ROLE_KEY"]);
const ticker = "TEST-RETENTION";
const bar = (timestamp: string): IntradayBar => ({ ticker, bar_time: timestamp, open: 100, high: 101, low: 99, close: 100.5, volume: 1000 });

describe("verified targeted intraday retention", () => {
  it.runIf(hasCredentials)("commits and reads back before pruning only expired intraday fixtures", async () => {
    const now = new Date("2026-12-08T20:00:00.000Z");
    const old5m = bar("2026-11-30T19:00:00.000Z"), recent5m = bar("2026-12-08T19:00:00.000Z");
    const old1h = bar("2026-11-01T19:00:00.000Z"), recent1h = bar("2026-12-08T19:00:00.000Z");
    try {
      const result = await new SupabaseIntradayStore().syncVerified([old5m, recent5m], [old1h, recent1h], now);
      expect(result).toMatchObject({ verified5m: 2, verified1h: 2, pruned5m: 1, pruned1h: 1 });
      const [oldFive, recentFive, oldHour, recentHour] = await Promise.all([
        supabaseAdmin.from("intraday_bars_5m").select("bar_time").eq("ticker", ticker).eq("bar_time", old5m.bar_time).maybeSingle(),
        supabaseAdmin.from("intraday_bars_5m").select("bar_time").eq("ticker", ticker).eq("bar_time", recent5m.bar_time).maybeSingle(),
        supabaseAdmin.from("intraday_bars_1h").select("bar_time").eq("ticker", ticker).eq("bar_time", old1h.bar_time).maybeSingle(),
        supabaseAdmin.from("intraday_bars_1h").select("bar_time").eq("ticker", ticker).eq("bar_time", recent1h.bar_time).maybeSingle(),
      ]);
      expect(oldFive.data).toBeNull(); expect(oldHour.data).toBeNull();
      expect(new Date(recentFive.data!.bar_time).toISOString()).toBe(recent5m.bar_time); expect(new Date(recentHour.data!.bar_time).toISOString()).toBe(recent1h.bar_time);
      const daily = await supabaseAdmin.from("daily_bars").select("ticker", { head: true, count: "exact" }).eq("ticker", ticker);
      expect(daily.count).toBe(0);
    } finally {
      await supabaseAdmin.from("intraday_bars_5m").delete().eq("ticker", ticker);
      await supabaseAdmin.from("intraday_bars_1h").delete().eq("ticker", ticker);
    }
  }, 30000);
});
