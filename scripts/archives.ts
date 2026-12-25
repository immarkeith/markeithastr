import { openHistory } from "../src/market-data/history";
const history = await openHistory({ includeDatabase: false, refresh: process.argv.includes("--refresh"), indexed: process.argv.includes("--indexed") ? "all" : false });
console.log(JSON.stringify({ verified: true, databaseUsed: false, alpacaUsed: false, archives: history.archives.map((a) => ({ id: a.spec.id, source: a.source, csvSha256: a.spec.csvSha256, rows: a.spec.rowCount, tickers: a.spec.tickerCount, firstDate: a.spec.firstDate, lastDate: a.spec.lastDate })) }, null, 2));
