import { easternDate } from "./calendar.js";
import { DETAIL_MS } from "./intraday.js";
import type { IntradayBar } from "./types.js";
import { RETENTION_RULES, baselineAt, return63, screenReasons, type DailyColumns, type DayState, type RetentionRules, type ScreenGroup } from "./retention-screen.js";

/**
 * Saturday's look back at the week's screening. The live list was made during the day from the single exchange (IEX); this
 * replays the same rules at the same fifteen-minute steps on the consolidated tape (SIP) with SIP reference values, so prices and
 * volumes from the two sources never meet in one calculation. It reports what the live screen got right, what it should not have
 * picked and what it missed. The live record is only read: nothing here changes what was known at the time, or any threshold.
 */
export const SCORED: ScreenGroup[] = ["long-term", "short-term", "popular", "day-2-day"];
/** Reference moves the review windows already use: Day-2-Day's one session and Short-Term's five. */
export const DAY_MOVE = 0.03, WEEK_MOVE = 0.10;
/** Popular's own minimum for a stock that can really be traded. */
export const TRADABLE_DOLLARS = 1_000_000;
/** Score changes tried on the week's data, for evidence only. */
export const SCORE_SHIFTS = [-10, -5, 0, 5, 10];
const LISTED = 25;

export interface LiveQualification { session_date: string; ticker: string; qualified_at: string; reasons: string[] }
export interface AuditInput {
  /** The week's sessions, and the longer list of daily sessions the reference values are built on (which includes them). */
  sessions: string[]; dates: string[]; daily: Map<string, DailyColumns>; bars(session: string): Promise<IntradayBar[]>;
  live: LiveQualification[];
  /** Stocks the live screen was looking at that week. A stock outside it could not have been picked live. */
  scanned: ReadonlySet<string>;
}
interface Follow { n: number; toClose: number; up: number; best: number }
const follow = (): Follow => ({ n: 0, toClose: 0, up: 0, best: 0 });
const add = (f: Follow, toClose: number, best: number) => { f.n++; f.toClose += toClose; if (toClose > 0) f.up++; f.best += best; };
const pct = (v: number) => Number((v * 100).toFixed(3));
const report = (f: Follow) => ({ count: f.n, averageToClosePct: f.n ? pct(f.toClose / f.n) : null, sharePositivePct: f.n ? Number(((f.up / f.n) * 100).toFixed(1)) : null, averageBestLaterPct: f.n ? pct(f.best / f.n) : null });
const shifted = (delta: number, base: RetentionRules): RetentionRules => ({ ...base, longTerm: { ...base.longTerm, minScore: base.longTerm.minScore + delta }, shortTerm: { ...base.shortTerm, minScore: base.shortTerm.minScore + delta },
  popular: { ...base.popular, minScore: base.popular.minScore + delta }, day2day: { ...base.day2day, minScore: base.day2day.minScore + delta } });

export interface FirstPass { time: number; reasons: ScreenGroup[]; price: number; toClose: number; best: number }
/** The first fifteen-minute step at which each stock met the rules, using only bars finished by that step. */
export function replayScreen(bars: Map<string, IntradayBar[]>, baseline: (ticker: string) => ReturnType<typeof baselineAt> | null, rules: RetentionRules = RETENTION_RULES): Map<string, FirstPass> {
  const out = new Map<string, FirstPass>();
  for (const [ticker, list] of bars) {
    const b = baseline(ticker);
    if (!b) continue;
    let day: DayState | null = null;
    for (const [i, bar] of list.entries()) {
      day = day ? { open: day.open, high: Math.max(day.high, bar.high), low: Math.min(day.low, bar.low), price: bar.close, volume: day.volume + bar.volume } : { open: bar.open, high: bar.high, low: bar.low, price: bar.close, volume: bar.volume };
      const reasons = screenReasons(b, day, rules);
      if (!reasons.length) continue;
      const later = list.slice(i + 1), last = list.at(-1)!.close;
      out.set(ticker, { time: Date.parse(bar.bar_time) + DETAIL_MS, reasons, price: bar.close, toClose: last / bar.close - 1, best: Math.max(0, ...later.map((x) => x.high / bar.close - 1)) });
      break;
    }
  }
  return out;
}

export async function auditScreening(input: AuditInput) {
  const { dates, daily } = input, spy = daily.get("SPY");
  if (!spy) throw new Error("SIP daily prices for SPY are missing; the market comparison cannot be made");
  const days: unknown[] = [], keep = new Set<string>(), total = { bothSources: follow(), liveOnly: follow(), missedScanned: follow(), missedNotScanned: follow() };
  const byGroup = new Map(SCORED.map((g) => [g, follow()])), shifts = SCORE_SHIFTS.map((delta) => ({ delta, picked: follow(), movers: 0, caught: 0 }));
  const weekQualified = new Set<string>();
  for (const session of input.sessions) {
    const i = dates.indexOf(session);
    if (i < 1) throw new Error(`No SIP daily prices around ${session}`);
    const market63 = return63(spy, i - 1), bars = new Map<string, IntradayBar[]>();
    for (const bar of await input.bars(session)) { if (easternDate(new Date(bar.bar_time)) !== session) throw new Error("A SIP bar belongs to another session"); const l = bars.get(bar.ticker); if (l) l.push(bar); else bars.set(bar.ticker, [bar]); }
    for (const l of bars.values()) l.sort((a, b) => a.bar_time < b.bar_time ? -1 : 1);
    const cache = new Map<string, ReturnType<typeof baselineAt> | null>();
    const baseline = (t: string) => { let b = cache.get(t); if (b === undefined) { const s = daily.get(t); b = s ? baselineAt(s, i - 1, market63) : null; cache.set(t, b); } return b; };
    const sip = replayScreen(bars, baseline);
    const live = new Map(input.live.filter((q) => q.session_date === session).map((q) => [q.ticker, q]));
    const liveScored = new Map([...live].filter(([, q]) => q.reasons.some((r) => SCORED.includes(r as ScreenGroup))));
    const change = (t: string) => { const s = daily.get(t), now = s?.c[i], before = s?.c[i - 1]; return now && before && Number.isFinite(now) && Number.isFinite(before) ? now / before - 1 : null; };
    const tradable = (t: string) => { const b = baseline(t); return Boolean(b?.avgDollarVolume20 && b.avgDollarVolume20 >= TRADABLE_DOLLARS && b.prevClose && b.prevClose >= RETENTION_RULES.minPrice); };
    const movers = [...bars.keys()].filter((t) => tradable(t) && (change(t) ?? 0) >= DAY_MOVE);
    const day = { both: 0, liveOnly: [] as Array<{ ticker: string; toClosePct: number }>, missed: [] as Array<{ ticker: string; at: string; reasons: ScreenGroup[]; toClosePct: number; scanned: boolean }>, liveUnpriced: 0 };
    for (const ticker of live.keys()) keep.add(ticker);
    for (const [ticker, q] of liveScored) {
      const hit = sip.get(ticker), list = bars.get(ticker) ?? [], known = list.filter((b) => Date.parse(b.bar_time) + DETAIL_MS <= Date.parse(q.qualified_at));
      weekQualified.add(ticker);
      const from = known.at(-1);
      if (!from) { day.liveUnpriced++; continue; }
      const toClose = list.at(-1)!.close / from.close - 1, best = Math.max(0, ...list.slice(known.length).map((x) => x.high / from.close - 1));
      if (hit) { day.both++; add(total.bothSources, toClose, best); }
      else { day.liveOnly.push({ ticker, toClosePct: pct(toClose) }); add(total.liveOnly, toClose, best); }
    }
    for (const [ticker, hit] of sip) {
      keep.add(ticker); weekQualified.add(ticker);
      for (const g of hit.reasons) add(byGroup.get(g)!, hit.toClose, hit.best);
      // A day whose live record is absent says nothing about what the live screen missed.
      if (!live.size || liveScored.has(ticker)) continue;
      const scanned = input.scanned.has(ticker);
      add(scanned ? total.missedScanned : total.missedNotScanned, hit.toClose, hit.best);
      day.missed.push({ ticker, at: new Date(hit.time).toISOString(), reasons: hit.reasons, toClosePct: pct(hit.toClose), scanned });
    }
    for (const s of shifts) {
      const picked = s.delta === 0 ? sip : replayScreen(bars, baseline, shifted(s.delta, RETENTION_RULES));
      for (const p of picked.values()) add(s.picked, p.toClose, p.best);
      s.movers += movers.length; s.caught += movers.filter((t) => picked.has(t)).length;
    }
    const unseen = movers.filter((t) => !sip.has(t) && !liveScored.has(t)).map((t) => ({ ticker: t, dayPct: pct(change(t)!) })).sort((a, b) => b.dayPct - a.dayPct);
    days.push({ session, stocksTraded: bars.size, liveQualified: liveScored.size, liveRecordPresent: live.size > 0, sipQualified: sip.size, confirmed: day.both,
      liveOnly: { count: day.liveOnly.length, first: day.liveOnly.sort((a, b) => a.toClosePct - b.toClosePct).slice(0, LISTED) }, liveWithoutSipPrice: day.liveUnpriced,
      missed: { count: day.missed.length, scanned: day.missed.filter((m) => m.scanned).length, first: day.missed.filter((m) => tradable(m.ticker)).sort((a, b) => b.toClosePct - a.toClosePct).slice(0, LISTED) },
      movers: { count: movers.length, live: movers.filter((t) => liveScored.has(t)).length, sip: movers.filter((t) => sip.has(t)).length, neverPicked: { count: unseen.length, first: unseen.slice(0, LISTED) } } });
  }
  // Moves that built up over the week without the stock ever meeting a rule.
  const first = dates.indexOf(input.sessions[0]!), last = dates.indexOf(input.sessions.at(-1)!), slow: Array<{ ticker: string; weekPct: number }> = [];
  for (const [ticker, s] of daily) {
    const a = s.c[first - 1], b = s.c[last], ref = baselineAt(s, first - 1, null);
    if (!a || !b || !Number.isFinite(a) || !Number.isFinite(b) || b / a - 1 < WEEK_MOVE || !ref.avgDollarVolume20 || ref.avgDollarVolume20 < TRADABLE_DOLLARS || a < RETENTION_RULES.minPrice || weekQualified.has(ticker)) continue;
    slow.push({ ticker, weekPct: pct(b / a - 1) });
  }
  slow.sort((a, b) => b.weekPct - a.weekPct);
  return { keep, report: {
    week: { first: input.sessions[0]!, last: input.sessions.at(-1)!, sessions: input.sessions.length }, rules: RETENTION_RULES.version, authoritative: "sip", live: "iex",
    note: "Prices after a stock was picked are used only to judge the pick. The live record and the saved thresholds are unchanged. One week is a small sample: a threshold changes only as a new, reviewed rules version.",
    pickedLiveAndConfirmed: report(total.bothSources), pickedLiveNotConfirmed: report(total.liveOnly), missedWhileScanned: report(total.missedScanned), missedOutsideLiveScan: report(total.missedNotScanned),
    afterEachRule: Object.fromEntries([...byGroup].map(([g, f]) => [g, report(f)])),
    ifScoresWereDifferent: shifts.map((s) => ({ scoreChange: s.delta, ...report(s.picked), dayMoves: s.movers, dayMovesPicked: s.caught, dayMovesPickedPct: s.movers ? Number(((s.caught / s.movers) * 100).toFixed(1)) : null })),
    weekMovesNeverPicked: { count: slow.length, first: slow.slice(0, LISTED) }, days } };
}
