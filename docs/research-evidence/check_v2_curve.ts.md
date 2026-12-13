# Archived exploratory source: check_v2_curve.ts

Captured December 13, 2026. Evidence only, not a production module or a certification of its results. Original temporary paths are preserved. Do not rerun validation-period experiments to tune candidates.

SHA-256: `c31a41525d0786626544dbe93e34d9e8293ac65ff9f47f69f2656bec69312303`

```typescript
import { loadMarketCsv } from "/dev-server/src/researchers/market";
import { runSwingReplay } from "/dev-server/src/researchers/engine";
import { POPULAR_V1 } from "/dev-server/src/researchers/popular/popular";

async function main() {
  const market = await loadMarketCsv("/tmp/astr/daily_bars.csv", "SPY", "2026-12-08");

  const POPULAR_V2 = {
    ...POPULAR_V1,
    key: "popular:walk-forward:v2",
    version: "popular-v2-emerging-attention",
    initialStopAtr: 2.5,
    exitSignal: undefined,
    signal(ctx: any, ti: number, si: number, own: any) {
      const s = ctx.base.market.series[ti]!, x = ctx.ind[ti]!;
      const c = s.c[si]!, p5 = s.c[si - 5]!;
      const normal = x.avgDollar[si - 1]!;
      if (!Number.isNaN(normal) && normal > 0) {
        const surge = x.dollar[si]! / normal;
        if (surge > 7.0) return "climax_surge_filter";
      }
      if (!Number.isNaN(p5) && c / p5 - 1 > 0.08) return "exhausted_hype_filter";
      return POPULAR_V1.signal(ctx, ti, si, own);
    }
  };

  const res1 = runSwingReplay(market, POPULAR_V1);
  const res2 = runSwingReplay(market, POPULAR_V2);

  console.log("V1 Metrics:", JSON.stringify(res1.metrics, null, 2));
  console.log("\nV2 Metrics:", JSON.stringify(res2.metrics, null, 2));
}

main().catch(console.error);

```
