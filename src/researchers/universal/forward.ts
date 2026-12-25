import type { Outcome } from "./rules";

/**
 * Forward paper results: trades a frozen formula version entered after the date its rules were last shaped. They are the only
 * results it had not seen. A finished trade is written once and never rewritten, so the record survives price-history cleanup
 * and a later price correction cannot quietly change the evidence.
 */
export const FORWARD_COLUMNS = ["ticker", "tag", "signal_date", "buy_date", "exit_date", "sessions_held", "net_return_pct", "exit_reason", "recorded_on"] as const;
export type ForwardRow = [ticker: string, tag: string, signalDate: string, buyDate: string, exitDate: string, sessions: number, netReturnPct: string, exitReason: string, recordedOn: string];
export interface ForwardOpen { ticker: string; tag: string; buyDate: string; sessions: number; netReturnPct: string }
export interface ForwardLedger {
  key: string; frozenOn: string; through: string | null; columns: readonly string[]; rows: ForwardRow[];
  /** Refreshed each day, not evidence: trades still open, and the combined P&L of every forward trade so far. */
  open: ForwardOpen[]; curveReturnPct: string | null;
}
export interface ForwardTrade {
  ticker: string; tag?: string; signalDate: string; entryDate: string; exitDate: string | null; sessions: number; netReturn: number; exitReason: string;
  status: "closed" | "open" | "unresolved"; marks: ReadonlyArray<readonly [string, number, number]>;
}

export const emptyLedger = (key: string, frozenOn: string): ForwardLedger => ({ key, frozenOn, through: null, columns: FORWARD_COLUMNS, rows: [], open: [], curveReturnPct: null });
const pct = (v: number) => (v * 100).toFixed(6);
const rowKey = (ticker: string, tag: string, buyDate: string) => `${ticker}|${tag}|${buyDate}`;

/** Adds today's newly finished forward trades. Saved rows are kept as written; a recomputed trade that disagrees is counted, not applied. */
export function mergeForward(ledger: ForwardLedger, trades: readonly ForwardTrade[], asOf: string) {
  if (ledger.columns.join() !== FORWARD_COLUMNS.join()) throw new Error("Saved forward results have unexpected columns");
  if (ledger.through !== null && asOf < ledger.through) throw new Error(`Forward results are already saved through ${ledger.through}; ${asOf} is earlier`);
  const saved = new Map(ledger.rows.map((r) => [rowKey(r[0], r[1], r[3]), r]));
  const rows = [...ledger.rows], open: ForwardOpen[] = [], seen = new Set<string>();
  let added = 0, disagreements = 0;
  for (const t of trades) {
    if (t.entryDate <= ledger.frozenOn || t.entryDate > asOf || t.status === "unresolved") continue;
    const tag = t.tag ?? "";
    if (t.status === "open" || t.exitDate === null || t.exitDate > asOf) { open.push({ ticker: t.ticker, tag, buyDate: t.entryDate, sessions: t.sessions, netReturnPct: pct(t.netReturn) }); continue; }
    const key = rowKey(t.ticker, tag, t.entryDate), held = saved.get(key);
    seen.add(key);
    if (held) { if (held[4] !== t.exitDate || held[6] !== pct(t.netReturn)) disagreements++; continue; }
    const row: ForwardRow = [t.ticker, tag, t.signalDate, t.entryDate, t.exitDate, t.sessions, pct(t.netReturn), t.exitReason, asOf];
    rows.push(row); saved.set(key, row); added++;
  }
  rows.sort((a, b) => a[3].localeCompare(b[3]) || a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
  const notReproduced = ledger.rows.filter((r) => !seen.has(rowKey(r[0], r[1], r[3]))).length;
  const curve = curveReturn(trades.filter((t) => t.entryDate > ledger.frozenOn && t.entryDate <= asOf));
  return { ledger: { ...ledger, through: asOf, rows, open, curveReturnPct: curve === null ? null : pct(curve) } satisfies ForwardLedger, added, disagreements, notReproduced };
}

/** Saved forward results as the unseen tier of grading: finished trades count, still-open ones are shown but prove nothing yet. */
export function forwardOutcomes(ledger: ForwardLedger): Outcome[] {
  return [
    ...ledger.rows.map((r): Outcome => ({ ticker: r[0], entryDate: r[3], exitDate: r[4], sessions: r[5], netReturn: Number(r[6]) / 100, status: "closed" })),
    ...ledger.open.map((o): Outcome => ({ ticker: o.ticker, entryDate: o.buyDate, exitDate: null, sessions: o.sessions, netReturn: Number(o.netReturnPct) / 100, status: "open" })),
  ];
}

/** Combined result of a set of trades as one P&L line: equal weight across everything open each session, compounded, net of costs. */
export function curveReturn(trades: readonly ForwardTrade[]): number | null {
  const daily = new Map<string, number[]>();
  for (const t of trades) {
    const last = t.marks.at(-1);
    if (t.status === "unresolved" || !last) continue;
    let previous = last[2] / (1 + t.netReturn);
    for (const [date, , net] of t.marks) { const list = daily.get(date) ?? []; list.push(net / previous - 1); daily.set(date, list); previous = net; }
  }
  if (!daily.size) return null;
  let index = 1;
  for (const date of [...daily.keys()].sort()) { const list = daily.get(date)!; index *= 1 + list.reduce((a, b) => a + b, 0) / list.length; }
  return index - 1;
}
