import type { DailyBar } from "../market-data/types";
import type { ReplayCandidate, ReplayConfig, StudyControls } from "./backtest-types";

export function barsByTicker(bars: DailyBar[]): Map<string, DailyBar[]> {
  const output = new Map<string, DailyBar[]>();
  for (const bar of bars) {
    const list = output.get(bar.ticker) ?? [];
    list.push(bar);
    output.set(bar.ticker, list);
  }
  for (const list of output.values()) list.sort((a, b) => a.bar_date.localeCompare(b.bar_date));
  return output;
}

export function previousBars(series: DailyBar[], decisionDate: string): DailyBar[] {
  return series.filter((bar) => bar.bar_date < decisionDate);
}

/** Uses only the prior completed session and earlier bars; the entry day's volume is unknowable at its open. */
export function knownVolumeRatio(series: DailyBar[], decisionDate: string, lookback = 20): number | null {
  const prior = previousBars(series, decisionDate);
  const current = prior.at(-1);
  const baseline = prior.slice(-(lookback + 1), -1);
  if (!current || baseline.length < lookback) return null;
  const mean = baseline.reduce((sum, bar) => sum + bar.volume, 0) / baseline.length;
  return mean > 0 ? current.volume / mean : null;
}

/** Wilder-style simple ATR baseline from true ranges completed before the decision open. */
export function knownAtr(series: DailyBar[], decisionDate: string, sessions: number): number | null {
  const prior = previousBars(series, decisionDate);
  if (prior.length < sessions + 1) return null;
  const ranges = prior.slice(1).map((bar, index) => {
    const previousClose = prior[index]?.close;
    if (previousClose === undefined) throw new Error("ATR previous close missing");
    return Math.max(bar.high - bar.low, Math.abs(bar.high - previousClose), Math.abs(bar.low - previousClose));
  });
  const selected = ranges.slice(-sessions);
  return selected.length === sessions ? selected.reduce((sum, value) => sum + value, 0) / sessions : null;
}

function windowReturn(series: DailyBar[], entryIndex: number, horizon: number): number | null {
  const entry = series[entryIndex];
  const exit = series[entryIndex + horizon];
  if (!entry || !exit || entry.open <= 0) return null;
  return exit.open / entry.open - 1;
}

function returnOnDates(series: DailyBar[], entryDate: string, exitDate: string): number | null {
  const entry = series.find((bar) => bar.bar_date === entryDate);
  const exit = series.find((bar) => bar.bar_date === exitDate);
  return entry && exit && entry.open > 0 ? exit.close / entry.open - 1 : null;
}

function mean(values: number[]): number | null {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
}

function weekday(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

/**
 * Measures an outcome only after its horizon has matured. Later replay decisions may use it;
 * the candidate that generated it can never use its own future result.
 */
export function computeStudy(
  config: ReplayConfig,
  candidate: ReplayCandidate,
  entryDate: string,
  horizon: number,
  series: Map<string, DailyBar[]>,
  allEventEntryDates: Set<string>,
): StudyControls {
  const own = series.get(candidate.ticker) ?? [];
  const entryIndex = own.findIndex((bar) => bar.bar_date === entryDate);
  const entry = entryIndex >= 0 ? own[entryIndex] : undefined;
  const exit = entryIndex >= 0 ? own[entryIndex + horizon] : undefined;
  const missing: string[] = [];
  if (!entry) missing.push("entry_bar");
  if (!exit) missing.push("horizon_bar_unresolved_or_not_matured");

  const rawReturn = entry && exit ? exit.open / entry.open - 1 : null;
  const marketReturn = rawReturn === null ? null : returnOnDates(series.get(config.marketTicker) ?? [], entryDate, exit?.bar_date ?? "");
  if (rawReturn !== null && marketReturn === null) missing.push("market_control_bars");

  const peerReturns: number[] = [];
  for (const peer of candidate.peers) {
    const value = rawReturn === null ? null : returnOnDates(series.get(peer) ?? [], entryDate, exit?.bar_date ?? "");
    if (value === null) missing.push(`peer_bars:${peer}`);
    else peerReturns.push(value);
  }
  const peerReturn = peerReturns.length === candidate.peers.length && peerReturns.length > 0 ? mean(peerReturns) : null;

  const historical: Array<{ entryDate: string; value: number }> = [];
  if (entryIndex >= 0) {
    for (let index = 0; index + horizon < entryIndex; index += 1) {
      const pastEntry = own[index];
      const pastExit = own[index + horizon];
      if (!pastEntry || !pastExit || allEventEntryDates.has(pastEntry.bar_date)) continue;
      const value = windowReturn(own, index, horizon);
      if (value !== null) historical.push({ entryDate: pastEntry.bar_date, value });
    }
  }
  const normal = historical.slice(-config.baselineWindows);
  const ownNormalReturn = normal.length === config.baselineWindows ? mean(normal.map((item) => item.value)) : null;
  if (ownNormalReturn === null) missing.push("own_normal_history");
  const matched = historical.filter((item) => weekday(item.entryDate) === weekday(entryDate)).slice(-config.matchedWindows);
  const matchedNonEventReturn = matched.length === config.matchedWindows ? mean(matched.map((item) => item.value)) : null;
  if (matchedNonEventReturn === null) missing.push("matched_non_event_windows");

  const volumeRatio = knownVolumeRatio(own, entryDate);
  if (volumeRatio === null) missing.push("entry_volume_history");
  const atr = knownAtr(own, entryDate, config.atrSessions);
  if (atr === null) missing.push("atr_history");

  const adjusted = (control: number | null) => rawReturn !== null && control !== null ? rawReturn - control : null;
  return {
    status: rawReturn !== null && marketReturn !== null && peerReturn !== null && ownNormalReturn !== null && matchedNonEventReturn !== null && volumeRatio !== null && atr !== null ? "resolved" : "unresolved",
    missing: [...new Set(missing)],
    rawReturn,
    marketReturn,
    peerReturn,
    ownNormalReturn,
    matchedNonEventReturn,
    marketAdjustedReturn: adjusted(marketReturn),
    peerAdjustedReturn: adjusted(peerReturn),
    ownNormalAdjustedReturn: adjusted(ownNormalReturn),
    matchedAdjustedReturn: adjusted(matchedNonEventReturn),
    entryVolumeRatio: volumeRatio,
    atr,
    maturityDate: exit?.bar_date ?? null,
  };
}

export function nullableDecimal(value: number | null): string | null {
  return value === null || !Number.isFinite(value) ? null : value.toFixed(10);
}
