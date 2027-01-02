import { addUtcDays } from "../market-data/calendar";
import type { Market } from "./market";
import { buildCurve, type ResearchTrade } from "./curve";
import { atr14, perTicker, splitNear } from "./indicators";
import { suspectedSplit } from "./short-term/spike";
import type { Observe } from "./universal/audits";

/** A suggested hold. It is the first evaluation point, never a forced exit. */
export type Checkpoint = { calendarDays: number } | { calendarMonths: number } | { sessions: number };
/** A researcher's own closed trades known at a decision date: count, net winners, and sessions held by those winners. */
export interface OwnHistory { n: number; wins: number; winSessions: number }
export interface SwingBase { market: Market; mi: number; active: boolean[]; atr: Array<Float64Array | null> }

export interface SwingRules<C> {
  key: string; version: string; marketTicker: string;
  /** null = whole stored market. */
  universe: readonly string[] | null;
  warmupSessions: number; slippagePerSide: number; splitLookbackSessions: number;
  initialStopAtr: number; extensionStopAtr: number; breakevenLock: number;
  prepare(base: SwingBase): C;
  /** At the close of session si: a score that qualifies, a rejection reason, or null when the stock has no bar. */
  signal(ctx: C, ti: number, si: number, own: OwnHistory): number | string | null;
  /** Decided at the signal close from outcomes already closed by then. */
  checkpoint(own: OwnHistory, all: OwnHistory): Checkpoint;
  /** At the checkpoint close: true = keep holding with a tightened stop, false = sell next open, null = inputs missing. */
  healthy(ctx: C, ti: number, k: number, entryPrice: number): boolean | null;
  /** Optional separate exit evidence checked every held session; a reason sells at the next open. */
  exitSignal?(ctx: C, ti: number, k: number): string | null;
}

/** Calendar arithmetic, not a 30-day approximation: the same day of a later month, clamped to that month's last day. */
export function addUtcMonths(date: string, months: number): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return target.toISOString().slice(0, 10);
}

interface OpenTrade extends ResearchTrade { e: number; ti: number; stop: number; peak: number; pending: string | null; cpDate: string | null; cpSessions: number | null }

/** Shared swing replay: next-open entries, ATR gap/touch stops, checkpoint-then-tighten, no cash, slot or maximum-hold limits. */
export function runSwingReplay<C>(market: Market, rules: SwingRules<C>, observe?: Observe) {
  const { sessions, tickers, series } = market;
  const mi = tickers.indexOf(rules.marketTicker);
  if (mi < 0) throw new Error("Market benchmark bars missing");
  const allowed = rules.universe ? new Set(rules.universe) : null;
  const active = tickers.map((t) => !allowed || allowed.has(t));
  const universeMissing = rules.universe ? rules.universe.filter((t) => !tickers.includes(t)) : [];
  const atr = perTicker(market, active, atr14);
  const near = perTicker(market, active, (s) => splitNear(s, rules.splitLookbackSessions));
  const ctx = rules.prepare({ market, mi, active, atr });
  const slip = rules.slippagePerSide;
  const attrition: Record<string, number> = {};
  const bump = (reason: string) => { attrition[reason] = (attrition[reason] ?? 0) + 1; };
  const own: OwnHistory[] = tickers.map(() => ({ n: 0, wins: 0, winSessions: 0 }));
  const all: OwnHistory = { n: 0, wins: 0, winSessions: 0 };
  const holding = new Uint8Array(tickers.length);
  const trades: OpenTrade[] = [];
  let open: OpenTrade[] = [];

  const finish = (t: OpenTrade, date: string, price: number, reason: string) => {
    t.marks.push([date, price, price * (1 - slip)]);
    t.exitDate = date; t.exitPrice = price; t.exitReason = reason; t.status = "closed";
    t.grossReturn = price / t.entryPrice - 1;
    t.netReturn = (price * (1 - slip)) / (t.entryPrice * (1 + slip)) - 1;
    for (const h of [own[t.ti]!, all]) { h.n++; if (t.netReturn > 0) { h.wins++; h.winSessions += t.sessions; } }
    holding[t.ti] = 0;
  };
  const unresolved = (t: OpenTrade, reason: string) => { t.status = "unresolved"; t.exitReason = reason; holding[t.ti] = 0; };

  const step = (t: OpenTrade, k: number): boolean => {
    const s = series[t.ti]!, date = sessions[k]!;
    const o = s.o[k]!, h = s.h[k]!, l = s.l[k]!, c = s.c[k]!;
    if (Number.isNaN(c)) { unresolved(t, "missing_bar_unresolved"); return false; }
    if (k > t.e && suspectedSplit(s.c[k - 1]!, o)) { unresolved(t, "suspected_split_unresolved"); return false; }
    t.sessions++;
    if (k > t.e) {
      if (t.pending) { finish(t, date, o, t.pending); return false; }
      if (o <= t.stop) { finish(t, date, o, t.extended ? "tightened_stop_gap_open" : "initial_stop_gap_open"); return false; }
    }
    if (l <= t.stop) { finish(t, date, t.stop, t.extended ? "tightened_stop_touch" : "initial_stop_touch"); return false; }
    t.marks.push([date, c, c * (1 - slip)]);
    t.peak = Math.max(t.peak, h);
    const a = atr[t.ti]![k]!;
    const trail = Number.isNaN(a) ? -Infinity : t.peak - rules.extensionStopAtr * a;
    const exit = rules.exitSignal?.(ctx, t.ti, k) ?? null;
    if (exit) { t.pending = exit; return true; }
    const due = t.cpSessions !== null ? t.sessions >= t.cpSessions : date >= t.cpDate!;
    if (!t.extended && due) {
      t.checkpointDate = date;
      const ok = rules.healthy(ctx, t.ti, k, t.entryPrice);
      if (ok === null) t.pending = "checkpoint_momentum_missing";
      else if (ok) {
        // Past the suggested hold: stay in, but the stop tightens at once and never loosens.
        t.extended = true; t.activationDate = date;
        t.stop = Math.max(t.stop, t.entryPrice * rules.breakevenLock, trail);
      } else t.pending = "checkpoint_momentum_not_healthy";
    } else if (t.extended) t.stop = Math.max(t.stop, trail);
    return true;
  };

  for (let si = rules.warmupSessions; si < sessions.length - 1; si++) {
    open = open.filter((t) => step(t, si));
    const date = sessions[si]!, nextDate = sessions[si + 1]!;
    for (let ti = 0; ti < tickers.length; ti++) {
      if (!active[ti]) continue;
      const s = series[ti]!, c = s.c[si]!;
      if (Number.isNaN(c)) continue;
      const a = atr[ti]![si]!;
      if (Number.isNaN(a)) { bump("indicator_history_missing"); continue; }
      const score = rules.signal(ctx, ti, si, own[ti]!);
      if (score === null) continue;
      // The optional observer only listens: it records each decision for the daily audits and cannot change one.
      if (typeof score === "string") { bump(score); observe?.({ ticker: tickers[ti]!, date, qualified: false, bought: false, reason: score }); continue; }
      const heldBack = (reason: string) => { bump(reason); observe?.({ ticker: tickers[ti]!, date, qualified: true, bought: false, reason, score }); };
      if (near[ti]![si]) { heldBack("suspected_split_in_lookback"); continue; }
      if (holding[ti]) { heldBack("qualified_already_holding"); continue; }
      const entry = s.o[si + 1]!;
      if (Number.isNaN(entry)) { heldBack("missing_next_session_bar_unresolved"); continue; }
      if (suspectedSplit(c, entry)) { heldBack("suspected_split_at_entry"); continue; }
      observe?.({ ticker: tickers[ti]!, date, qualified: true, bought: true, reason: "bought", score });
      const cp = rules.checkpoint(own[ti]!, all);
      bump("sessions" in cp ? "qualified_checkpoint_from_own_results" : "qualified_starting_checkpoint");
      const stop = entry - rules.initialStopAtr * a;
      const trade: OpenTrade = {
        ticker: tickers[ti]!, signalDate: date, entryDate: nextDate, entryPrice: entry, initialStop: stop,
        checkpointDate: null, exitDate: null, exitPrice: null, exitReason: "open_at_data_end", status: "open",
        extended: false, activationDate: null, sessions: 0, grossReturn: 0, netReturn: 0, score, marks: [],
        e: si + 1, ti, stop, peak: entry, pending: null,
        cpDate: "calendarDays" in cp ? addUtcDays(nextDate, cp.calendarDays) : "calendarMonths" in cp ? addUtcMonths(nextDate, cp.calendarMonths) : null,
        cpSessions: "sessions" in cp ? cp.sessions : null,
      };
      holding[ti] = 1; trades.push(trade); open.push(trade);
    }
  }
  const last = sessions.length - 1;
  open = open.filter((t) => t.e > last || step(t, last));
  for (const t of open) {
    const mark = t.marks.at(-1);
    if (!mark) { t.status = "unresolved"; t.exitReason = "no_marked_session"; continue; }
    t.grossReturn = mark[1] / t.entryPrice - 1;
    t.netReturn = mark[2] / (t.entryPrice * (1 + slip)) - 1;
  }
  const spy = series[mi]!;
  const closeByDate = new Map(sessions.map((d, i) => [d, spy.c[i]!]));
  const curve = buildCurve(trades, sessions, (d) => { const v = closeByDate.get(d); return v === undefined || Number.isNaN(v) ? null : v; }, slip);
  return { trades: trades as ResearchTrade[], attrition, universeMissing, ...curve };
}
