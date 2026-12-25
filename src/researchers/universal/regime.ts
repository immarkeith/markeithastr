import { UNIVERSAL_RULES, type UniversalRules } from "./rules";

export type Regime = "bull" | "bear" | "sideways";

/**
 * Market mood on each date, from benchmark levels up to the session before it only, so the label a trade gets at entry
 * never contains that day's or any later price. Dates without enough earlier history get no label.
 */
export function regimeByDate(dates: readonly string[], levels: readonly number[], rules: UniversalRules = UNIVERSAL_RULES): Map<string, Regime> {
  if (dates.length !== levels.length) throw new Error("Benchmark dates and levels differ in length");
  const out = new Map<string, Regime>(), look = rules.regimeLookbackSessions;
  for (let i = look + 1; i < dates.length; i++) {
    const now = levels[i - 1]!, then = levels[i - 1 - look]!;
    if (!(now > 0) || !(then > 0)) continue;
    const change = now / then - 1;
    out.set(dates[i]!, change > rules.regimeBand ? "bull" : change < -rules.regimeBand ? "bear" : "sideways");
  }
  return out;
}
