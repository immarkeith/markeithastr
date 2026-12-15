// Vercel serverless function: secured post-close daily-bar sync.
// Vercel Cron sends `Authorization: Bearer $CRON_SECRET`.
import { AlpacaMarketDataClient } from "../../src/market-data/alpaca";
import { runCatchUp } from "../../src/market-data/catch-up";
import { loadCollectionHolds } from "../../src/market-data/collection-holds";
import { openHistory, archiveAwareStore } from "../../src/market-data/history";
import { isAuthorizedCron } from "../../src/market-data/cron-auth";
import { SupabaseMarketDataStore } from "../../src/market-data/supabase-store";

export const config = { maxDuration: 300 };

export async function GET(request: Request): Promise<Response> {
  if (!isAuthorizedCron(request.headers.get("authorization"), process.env["CRON_SECRET"])) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const keyId = process.env["ALPACA_LIVE_KEY_ID"];
  const secretKey = process.env["ALPACA_LIVE_SECRET_KEY"];
  if (!keyId || !secretKey) return Response.json({ error: "Alpaca credentials missing" }, { status: 500 });
  try {
    const client = new AlpacaMarketDataClient({
      keyId,
      secretKey,
      tradingBaseUrl: process.env["ALPACA_LIVE_ENDPOINT"] ?? "https://api.alpaca.markets",
    });
    const history = await openHistory({ includeDatabase: false });
    const result = await runCatchUp(client, archiveAwareStore(new SupabaseMarketDataStore(), history), { mode: "daily", archiveLastDate: history.lastDate, approvalHolds: await loadCollectionHolds() });
    const status = result.unresolvedGaps > 0 ? 207 : 200;
    return Response.json({
      runId: result.runId,
      sessions: result.expectedSessions,
      newBars: result.newBars,
      verifiedNoBar: result.verifiedNoBar,
      unresolvedGaps: result.unresolvedGaps,
      totalRows: result.after.row_count,
      lastDate: result.after.last_date,
    }, { status });
  } catch (error) {
    console.error("daily sync failed", error);
    return Response.json({ error: "Daily sync failed" }, { status: 500 });
  }
}
