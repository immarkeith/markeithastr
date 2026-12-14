import { AlpacaMarketDataClient } from "../src/market-data/alpaca";
import { openHistory } from "../src/market-data/history";
import { recoverDailyBar } from "../src/market-data/recovery";
import { SupabaseMarketDataStore } from "../src/market-data/supabase-store";
const ticker = process.argv[2], date = process.argv[3];
if (!ticker || !date) throw new Error("Usage: data:recover <ticker> <YYYY-MM-DD> (persists genuinely recovered prices)");
const history = await openHistory();
const client = new AlpacaMarketDataClient({ keyId:process.env["ALPACA_LIVE_KEY_ID"] ?? "",secretKey:process.env["ALPACA_LIVE_SECRET_KEY"] ?? "" });
console.log(JSON.stringify(await recoverDailyBar(history,new SupabaseMarketDataStore(),client,ticker,date),null,2));
