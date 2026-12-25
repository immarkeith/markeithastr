import type { ResearchTrade } from "../curve";

export interface EarlierExitStudy {
  trades: number; actualAverage: number | null;
  /** Average result had every trade been sold at the close of its Nth held session, unless it had already ended. */
  bySession: Array<{ session: number; average: number; changed: number }>;
  best: { session: number; average: number; improvement: number } | null;
  /** Share of trades where some earlier close was worth more than the actual exit, and the average amount given back from the best close. */
  shareBetterEarlier: number | null; averageGivenBack: number | null;
  note: string;
}

/**
 * Protective stops never loosen; this asks the separate question of whether selling sooner would have paid more.
 * It reads the per-session values a replay already recorded, uses closes only (the order of prices inside a session is unknown),
 * and returns a hypothesis: a different exit is a new version to replay, never an edit to a saved one.
 */
export function earlierExitStudy(trades: readonly ResearchTrade[], maxSession = 60): EarlierExitStudy {
  const usable = trades.filter((t) => t.status === "closed" && t.marks.length > 0);
  const paths = usable.map((t) => {
    const cost = t.marks.at(-1)![2] / (1 + t.netReturn);
    return { actual: t.netReturn, closes: t.marks.slice(0, -1).map((m) => m[2] / cost - 1) };
  });
  const note = "Hypothesis from examined history; an earlier exit must be replayed as a new version and confirmed on unseen results.";
  if (!paths.length) return { trades: 0, actualAverage: null, bySession: [], best: null, shareBetterEarlier: null, averageGivenBack: null, note };
  const actualAverage = paths.reduce((a, p) => a + p.actual, 0) / paths.length;
  const longest = Math.min(maxSession, Math.max(...paths.map((p) => p.closes.length)));
  const bySession: EarlierExitStudy["bySession"] = [];
  for (let session = 1; session <= longest; session++) {
    let sum = 0, changed = 0;
    for (const p of paths) {
      const early = p.closes[session - 1];
      if (early === undefined) sum += p.actual; else { sum += early; changed++; }
    }
    bySession.push({ session, average: sum / paths.length, changed });
  }
  const top = bySession.reduce<EarlierExitStudy["bySession"][number] | null>((a, b) => (!a || b.average > a.average ? b : a), null);
  let better = 0, givenBack = 0;
  for (const p of paths) {
    const peak = p.closes.length ? Math.max(...p.closes) : -Infinity;
    if (peak > p.actual) { better++; givenBack += peak - p.actual; }
  }
  return {
    trades: paths.length, actualAverage, bySession,
    best: top && top.average > actualAverage ? { session: top.session, average: top.average, improvement: top.average - actualAverage } : null,
    shareBetterEarlier: better / paths.length, averageGivenBack: givenBack / paths.length, note,
  };
}
