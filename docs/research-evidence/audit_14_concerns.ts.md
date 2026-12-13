# Archived exploratory source: audit_14_concerns.ts

Captured December 13, 2026. Evidence only, not a production module or a certification of its results. Original temporary paths are preserved. These audit scripts replay the saved V1 rule sets on the full history, including the period from July 2024, so their sweeps are not fresh validation.

SHA-256: `1b4db558a8439b711fb53015585dd7680fa69c2ec9ca7ec07f35c84294d71cab`

```typescript
import { loadMarketCsv } from "/dev-server/src/researchers/market";
import { RESEARCHERS } from "/dev-server/src/researchers/registry";
import { runSwingReplay } from "/dev-server/src/researchers/engine";
import { atr14, rollMean } from "/dev-server/src/researchers/indicators";

async function main() {
  console.log("Loading market data from /tmp/astr/daily_bars.csv...");
  const t0 = Date.now();
  const market = await loadMarketCsv("/tmp/astr/daily_bars.csv", "SPY", "2026-12-08");
  console.log(`Loaded ${market.tickers.length} tickers, ${market.sessions.length} sessions in ${(Date.now() - t0)/1000}s`);

  // 1. Trade count verification: BYOB and Long-Term
  console.log("\n=======================================================");
  console.log("1. TRADE COUNT VERIFICATION (BYOB & LONG-TERM)");
  console.log("=======================================================");

  const byobDef = RESEARCHERS["byob"]!;
  const byobRes = byobDef.run(market);
  console.log("BYOB Verified Executed Trades:", byobRes.trades.length);
  console.log("BYOB Attrition:", JSON.stringify(byobRes.attrition, null, 2));

  const ltDef = RESEARCHERS["long-term"]!;
  const ltRes = ltDef.run(market);
  console.log("Long-Term Verified Executed Trades:", ltRes.trades.length);
  console.log("Long-Term Attrition:", JSON.stringify(ltRes.attrition, null, 2));

  // Compute total qualifying signal instances including already holding
  const byobTotalSignals = byobRes.trades.length + (byobRes.attrition["qualified_already_holding"] ?? 0);
  const ltTotalSignals = ltRes.trades.length + (ltRes.attrition["qualified_already_holding"] ?? 0);
  console.log(`BYOB Total Qualifying Occurrences: ${byobTotalSignals} (Executed: ${byobRes.trades.length}, Blocked by existing open position: ${byobRes.attrition["qualified_already_holding"]})`);
  console.log(`Long-Term Total Qualifying Occurrences: ${ltTotalSignals} (Executed: ${ltRes.trades.length}, Blocked by existing open position: ${ltRes.attrition["qualified_already_holding"]})`);

  // Average sessions held
  const avgByobHold = byobRes.trades.reduce((a, t) => a + t.sessions, 0) / byobRes.trades.length;
  const avgLtHold = ltRes.trades.reduce((a, t) => a + t.sessions, 0) / ltRes.trades.length;
  console.log(`BYOB Average Holding Duration: ${avgByobHold.toFixed(1)} sessions`);
  console.log(`Long-Term Average Holding Duration: ${avgLtHold.toFixed(1)} sessions`);

  // 4. Market Condition Testing: SPY regimes
  console.log("\n=======================================================");
  console.log("4. MARKET CONDITION TESTING (BULL, BEAR, SIDEWAYS)");
  console.log("=======================================================");
  const spyIdx = market.tickers.indexOf("SPY");
  const spySeries = market.series[spyIdx]!;
  const spySma200 = rollMean(spySeries.c, 200);

  // Define regime for each session:
  // Bullish: SPY > SMA200 and SPY >= 1.02 * SMA200
  // Bearish: SPY < SMA200 and SPY <= 0.98 * SMA200
  // Sideways: SPY within +/- 2% of SMA200 or choppy
  const regimes = new Array<"bull" | "bear" | "sideways" | "unclassified">(market.sessions.length);
  for (let i = 0; i < market.sessions.length; i++) {
    const c = spySeries.c[i]!;
    const m = spySma200[i]!;
    if (isNaN(m) || isNaN(c)) { regimes[i] = "unclassified"; continue; }
    const ratio = c / m;
    if (ratio >= 1.02) regimes[i] = "bull";
    else if (ratio <= 0.98) regimes[i] = "bear";
    else regimes[i] = "sideways";
  }

  const sessionMap = new Map(market.sessions.map((s, i) => [s, i]));

  for (const [key, resDef] of Object.entries(RESEARCHERS)) {
    const res = resDef.run(market);
    const closed = res.trades.filter(t => t.status === "closed");
    
    const byRegime: Record<string, { n: number; wins: number; sumRet: number; grossWins: number; grossLoss: number }> = {
      bull: { n: 0, wins: 0, sumRet: 0, grossWins: 0, grossLoss: 0 },
      bear: { n: 0, wins: 0, sumRet: 0, grossWins: 0, grossLoss: 0 },
      sideways: { n: 0, wins: 0, sumRet: 0, grossWins: 0, grossLoss: 0 },
    };

    for (const t of closed) {
      const entrySi = sessionMap.get(t.entryDate);
      if (entrySi === undefined) continue;
      const reg = regimes[entrySi];
      if (!reg || reg === "unclassified") continue;
      const r = byRegime[reg]!;
      r.n++;
      r.sumRet += t.netReturn;
      if (t.netReturn > 0) {
        r.wins++;
        r.grossWins += t.netReturn;
      } else {
        r.grossLoss += Math.abs(t.netReturn);
      }
    }

    console.log(`\nResearcher: ${resDef.name} (${key})`);
    for (const reg of ["bull", "bear", "sideways"] as const) {
      const d = byRegime[reg]!;
      const winRate = d.n > 0 ? (d.wins / d.n * 100).toFixed(1) : "0.0";
      const avgRet = d.n > 0 ? (d.sumRet / d.n * 100).toFixed(2) : "0.00";
      const pf = d.grossLoss > 0 ? (d.grossWins / d.grossLoss).toFixed(3) : (d.grossWins > 0 ? "Inf" : "N/A");
      console.log(`  ${reg.toUpperCase().padEnd(8)}: Trades: ${d.n.toString().padStart(5)}, WinRate: ${winRate.padStart(5)}%, AvgNet: ${avgRet.padStart(6)}%, PF: ${pf.padStart(6)}`);
    }
  }
}

main().catch(console.error);

```
