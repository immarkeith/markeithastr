import type { DailyBar } from "../../market-data/types";
import { barsByTicker } from "../event-study";
import type { ReplayRecord } from "../backtest-types";
import type { CompanyRole } from "../formula-v0";
import { computeIndicators, type IndicatorSeries } from "./indicators";
import { HORIZON_GRID, fixedHorizonOutcome, netReturn, ratchetTrailStop } from "./horizons";
import { curvedGrade, dualGate, hierarchicalMean, stats } from "./grading";
import { TECHNICAL_SETUPS, momentumHealthy, pullbackInTrend, relativeStrength, volatilityBreakout, type SetupName } from "./setups";
import type { ContinuousConfig, Trade, UniverseMember } from "./types";

const d6 = (v: number) => v.toFixed(6);

interface Observation { setup: SetupName; ticker: string; role: CompanyRole; signalDate: string; outcomes: Array<{ net: number; maturity: string } | null> }

/** Adaptive exit: scheduled horizon is the first checkpoint; healthy momentum extends under a ratcheting ATR trail. */
export function simulateTrade(s: IndicatorSeries, e: number, horizon: number, initialStop: number, cfg: Pick<ContinuousConfig, "slippagePerSide" | "trailStopAtr">) {
  const bars = s.bars;
  const entry = bars[e]!;
  let stop = initialStop, trail: number | null = null, highest = -Infinity;
  let extended = false, activation: number | null = null, pending: string | null = null;
  const marks: Array<[string, number, number]> = [];
  const fill = (k: number, price: number, reason: string) => {
    marks.push([bars[k]!.bar_date, price, price * (1 - cfg.slippagePerSide)]);
    return { exitIndex: k, exitPrice: price, reason, extended, activation, marks };
  };
  for (let k = e; k < bars.length; k++) {
    const bar = bars[k]!;
    if (k > e) {
      if (pending) return fill(k, bar.open, pending);
      if (bar.open <= stop) return fill(k, bar.open, extended ? "trail_stop_gap_open" : "initial_stop_gap_open");
    }
    if (bar.low <= stop) return fill(k, stop, extended ? "trail_stop_touch" : "initial_stop_touch");
    marks.push([bar.bar_date, bar.close, bar.close]);
    const held = k - e + 1;
    const healthy = momentumHealthy(s, k);
    const atr = s.atr14[k];
    if (!extended && held === horizon) {
      if (healthy && atr != null) {
        extended = true; activation = k; highest = bar.high;
        trail = ratchetTrailStop(null, highest, atr, cfg.trailStopAtr);
        stop = Math.max(stop, trail);
      } else pending = healthy === null ? "scheduled_checkpoint_momentum_missing" : "scheduled_checkpoint_momentum_not_healthy";
    } else if (extended) {
      highest = Math.max(highest, bar.high);
      if (atr != null) { trail = ratchetTrailStop(trail, highest, atr, cfg.trailStopAtr); stop = Math.max(stop, trail); }
      if (healthy !== true) pending = "trend_extension_momentum_deteriorated";
    }
  }
  void entry;
  return { exitIndex: null, exitPrice: null, reason: "open_at_data_end", extended, activation, marks };
}

function eligible(m: UniverseMember, date: string) {
  return date >= m.eligibleFrom && (m.eligibleTo === null || date <= m.eligibleTo);
}

export function runContinuousReplay(cfg: ContinuousConfig, allBars: DailyBar[]) {
  const byTicker = barsByTicker(allBars.filter((b) => b.bar_date <= cfg.endDate));
  const market = byTicker.get(cfg.marketTicker);
  if (!market?.length) throw new Error("Market benchmark bars missing");
  const marketInd = computeIndicators(market);
  const marketIndex = new Map(market.map((b, i) => [b.bar_date, i]));
  const sessions = market.map((b) => b.bar_date).filter((d) => d >= cfg.startDate && d <= cfg.endDate);
  const sessionIndex = new Map(sessions.map((d, i) => [d, i]));
  const series = new Map<string, { ind: IndicatorSeries; idx: Map<string, number> }>();
  for (const m of cfg.universe) {
    const bars = byTicker.get(m.ticker);
    if (bars?.length) series.set(m.ticker, { ind: computeIndicators(bars), idx: new Map(bars.map((b, i) => [b.bar_date, i])) });
  }

  const attrition: Record<string, Record<string, number>> = {};
  const bump = (setup: string, reason: string) => { (attrition[setup] ??= {})[reason] = ((attrition[setup] ??= {})[reason] ?? 0) + 1; };
  const observations: Observation[] = [];
  const gradeHistory = new Map<SetupName, Array<{ session: number; score: number }>>();
  const trades: Trade[] = [];
  const openUntil = new Map<string, string>(); // `${setup}|${ticker}` -> exit date (or "9999" when open at end)
  const records: ReplayRecord[] = [];
  const missingUniverse = cfg.universe.filter((m) => !series.has(m.ticker)).map((m) => m.ticker);

  for (let si = 0; si < sessions.length - 1; si++) {
    const date = sessions[si]!, nextDate = sessions[si + 1]!;
    const mi = marketIndex.get(date)!;
    const marketRet50 = marketInd.ret50[mi] ?? null;
    const todaysScores: Array<{ setup: SetupName; score: number }> = [];
    const triggers: Array<{ setup: SetupName; m: UniverseMember; i: number; reason: string; features: Record<string, number | null> }> = [];

    for (const m of cfg.universe) {
      const ser = series.get(m.ticker);
      if (!eligible(m, date) || !eligible(m, nextDate)) continue;
      const i = ser?.idx.get(date);
      if (!ser || i === undefined) { for (const st of TECHNICAL_SETUPS) bump(st, "missing_bar_unresolved"); continue; }
      if (ser.ind.bars[i + 1]?.bar_date !== nextDate) { for (const st of TECHNICAL_SETUPS) bump(st, "missing_next_session_bar_unresolved"); continue; }
      const rs = relativeStrength(ser.ind, i, marketRet50);
      for (const [setup, check] of [["volatility_breakout", volatilityBreakout(ser.ind, i, rs, cfg.setupParams)], ["pullback_in_trend", pullbackInTrend(ser.ind, i, rs, cfg.setupParams)]] as const) {
        bump(setup, check.triggered ? "triggered" : check.reason);
        if (check.triggered) triggers.push({ setup, m, i, reason: check.reason, features: check.features });
      }
    }
    for (const link of cfg.catalystLinks) {
      bump("catalyst_strategies", link.parentEvidenceStatus === "verified" && link.exposureEvidenceStatus === "verified" ? "verified_link_scheduling_not_implemented_in_v1" : "link_evidence_unverified_missing");
    }

    for (const t of triggers) {
      const ser = series.get(t.m.ticker)!;
      const e = t.i + 1;
      const atr = ser.ind.atr14[t.i];
      const entryOpen = ser.ind.bars[e]!.open;
      if (atr == null || atr <= 0) { bump(t.setup, "missing_atr_unresolved"); continue; }
      const stop = entryOpen - cfg.initialStopAtr * atr;
      // Learning uses only observations whose outcomes matured at or before this close.
      const prior = observations.filter((o) => o.setup === t.setup);
      let best: { h: number; score: number; expected: number; pf: number | null; nG: number; nR: number; nT: number } | null = null;
      HORIZON_GRID.forEach((h, hi) => {
        const g: number[] = [], r: number[] = [], k: number[] = [];
        for (const o of prior) {
          const out = o.outcomes[hi];
          if (!out || out.maturity > date) continue;
          g.push(out.net);
          if (o.role === t.m.role) r.push(out.net);
          if (o.ticker === t.m.ticker) k.push(out.net);
        }
        if (g.length < cfg.minSetupObservations) return;
        const sg = stats(g), sr = stats(r), sk = stats(k);
        const expected = hierarchicalMean(sg, sr, sk);
        const pool = sr.n >= 2 ? sr : sg;
        const score = pool.std > 0 ? expected / pool.std : expected;
        if (!best || score > best.score) best = { h, score, expected, pf: pool.profitFactor, nG: sg.n, nR: sr.n, nT: sk.n };
      });
      observations.push({
        setup: t.setup, ticker: t.m.ticker, role: t.m.role, signalDate: date,
        outcomes: HORIZON_GRID.map((h) => {
          const out = fixedHorizonOutcome(ser.ind.bars, e, h, stop, cfg.slippagePerSide);
          return out ? { net: out.net, maturity: ser.ind.bars[out.maturityIndex]!.bar_date } : null;
        }),
      });
      const chosen = best as { h: number; score: number; expected: number; pf: number | null; nG: number; nR: number; nT: number } | null;
      const evalKey = `${cfg.key}:trigger:${t.setup}:${t.m.ticker}:${date}`;
      const base = {
        methodology_version: cfg.methodologyVersion, setup: t.setup, ticker: t.m.ticker, company_role: t.m.role,
        signal_date: date, entry_date: nextDate, trigger: t.reason,
        features: Object.fromEntries(Object.entries(t.features).map(([k, v]) => [k, v === null ? null : d6(v)])),
      };
      if (!chosen) {
        bump(t.setup, "observing_insufficient_matured_setup_history");
        records.push({ category: "evaluations", key: evalKey, payload: { ...base, lifecycle: "observing", decision: "observing_insufficient_matured_setup_history" } });
        continue;
      }
      todaysScores.push({ setup: t.setup, score: chosen.expected });
      const lookback = (gradeHistory.get(t.setup) ?? []).filter((x) => x.session >= si - cfg.gradeLookbackSessions).map((x) => x.score);
      const grade = lookback.length >= cfg.minGradeSamples ? curvedGrade(chosen.expected, lookback) : null;
      const gate = dualGate(chosen.expected, chosen.pf === Infinity ? Number.MAX_VALUE : chosen.pf, grade, cfg.expectedNetFloor, cfg.minGrade);
      let decision = gate.reason;
      const holdKey = `${t.setup}|${t.m.ticker}`;
      if (gate.qualified && (openUntil.get(holdKey) ?? "") >= nextDate) decision = "qualified_already_holding_same_setup";
      bump(t.setup, decision);
      const payload = {
        ...base, lifecycle: gate.qualified ? "graduated_eligible" : "candidate", decision,
        scheduled_horizon_sessions: chosen.h, expected_net_return: d6(chosen.expected), risk_adjusted_score: d6(chosen.score),
        profit_factor: chosen.pf === null ? null : chosen.pf === Infinity ? "no_losses" : d6(chosen.pf),
        curved_grade: grade === null ? null : d6(grade), grade_sample: lookback.length,
        sample_sizes: { setup: chosen.nG, role: chosen.nR, ticker: chosen.nT }, shrinkage_k: 2,
      };
      records.push({ category: "evaluations", key: evalKey, payload });
      if (decision !== "qualified") continue;
      const sim = simulateTrade(ser.ind, e, chosen.h, stop, cfg);
      const exitDate = sim.exitIndex === null ? null : ser.ind.bars[sim.exitIndex]!.bar_date;
      const exitPrice = sim.exitPrice;
      const last = sim.marks.at(-1)!;
      const trade: Trade = {
        key: `${cfg.key}:trade:${t.setup}:${t.m.ticker}:${nextDate}`, setup: t.setup, ticker: t.m.ticker, role: t.m.role,
        signalDate: date, entryDate: nextDate, entryOpen, initialStop: stop, scheduledHorizon: chosen.h,
        exitDate, exitPrice, exitReason: sim.exitIndex === null && ser.ind.bars.at(-1)!.bar_date < cfg.endDate ? "open_bars_ended_unresolved_missing" : sim.reason,
        extended: sim.extended, activationDate: sim.activation === null ? null : ser.ind.bars[sim.activation]!.bar_date,
        actualSessions: sim.marks.length, grossReturn: last[1] / entryOpen - 1,
        netReturn: exitPrice === null ? last[1] / (entryOpen * (1 + cfg.slippagePerSide)) - 1 : netReturn(entryOpen, exitPrice, cfg.slippagePerSide),
        marks: sim.marks,
      };
      trades.push(trade);
      openUntil.set(holdKey, exitDate ?? "9999-12-31");
    }
    for (const s of todaysScores) {
      const list = gradeHistory.get(s.setup) ?? [];
      list.push({ session: si, score: s.score });
      gradeHistory.set(s.setup, list);
    }
  }

  // Combined equal-weight curve of every concurrently open hypothetical trade; no cash or slot limits.
  const daily = new Map<string, Array<{ trade: Trade; gross: number; net: number }>>();
  for (const trade of trades) {
    let prevGross = trade.entryOpen, prevNet = trade.entryOpen * (1 + cfg.slippagePerSide);
    for (const [date, g, n] of trade.marks) {
      const list = daily.get(date) ?? [];
      list.push({ trade, gross: g / prevGross - 1, net: n / prevNet - 1 });
      daily.set(date, list);
      prevGross = g; prevNet = n;
    }
  }
  const firstEntry = trades.map((t) => t.entryDate).sort()[0] ?? null;
  const curveSessions = firstEntry ? sessions.filter((d) => d >= firstEntry) : [];
  let netIndex = 1, grossIndex = 1, peak = 1, maxDd = 0, exposed = 0, peakConcurrent = 0;
  const pnlRows: ReplayRecord[] = [];
  const spyStart = firstEntry ? market[(marketIndex.get(firstEntry) ?? 1) - 1]?.close ?? null : null;
  let spyPeak = 0, spyMaxDd = 0;
  for (const date of curveSessions) {
    const list = daily.get(date) ?? [];
    const avgNet = list.length ? list.reduce((a, x) => a + x.net, 0) / list.length : 0;
    const avgGross = list.length ? list.reduce((a, x) => a + x.gross, 0) / list.length : 0;
    const before = netIndex;
    netIndex *= 1 + avgNet; grossIndex *= 1 + avgGross;
    peak = Math.max(peak, netIndex); maxDd = Math.max(maxDd, 1 - netIndex / peak);
    if (list.length) exposed++;
    peakConcurrent = Math.max(peakConcurrent, list.length);
    const spyClose = market[marketIndex.get(date)!]!.close;
    spyPeak = Math.max(spyPeak, spyClose); spyMaxDd = Math.max(spyMaxDd, 1 - spyClose / spyPeak);
    const byTicker: Record<string, string> = {}, bySetup: Record<string, string> = {};
    for (const x of list) {
      const c = (before * x.net) / list.length * 100;
      byTicker[x.trade.ticker] = d6(Number(byTicker[x.trade.ticker] ?? 0) + c);
      bySetup[x.trade.setup] = d6(Number(bySetup[x.trade.setup] ?? 0) + c);
    }
    pnlRows.push({ category: "pnl", key: `${cfg.key}:pnl:${date}`, payload: {
      methodology_version: cfg.methodologyVersion, bar_date: date, open_trades: list.length,
      daily_return_net: d6(avgNet), index_net: d6(netIndex * 100), index_gross: d6(grossIndex * 100),
      cumulative_return_net_pct: d6((netIndex - 1) * 100), drawdown_pct: d6((1 - netIndex / peak) * 100),
      spy_cumulative_return_pct: spyStart ? d6((spyClose / spyStart - 1) * 100) : null,
      by_ticker_points: byTicker, by_setup_points: bySetup,
      curve_model: "equal_weight_all_open_hypothetical_trades_starting_index_100; net of slippage",
    } });
  }

  const closed = trades.filter((t) => t.exitDate !== null);
  const wins = closed.filter((t) => t.netReturn > 0), losses = closed.filter((t) => t.netReturn <= 0);
  const sumW = wins.reduce((a, t) => a + t.netReturn, 0), sumL = -losses.reduce((a, t) => a + t.netReturn, 0);
  const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  const pct = (v: number | null) => (v === null ? null : d6(v * 100));
  const spyEnd = market[marketIndex.get(sessions.at(-1)!)!]!.close;
  const metrics = {
    trades: trades.length, closed_trades: closed.length, open_at_end: trades.length - closed.length,
    total_return_net_pct: d6((netIndex - 1) * 100), total_return_gross_pct: d6((grossIndex - 1) * 100),
    max_drawdown_pct: d6(maxDd * 100), profit_factor: sumL > 0 ? d6(sumW / sumL) : null,
    win_rate_pct: closed.length ? d6((wins.length / closed.length) * 100) : null,
    average_win_pct: pct(mean(wins.map((t) => t.netReturn))), average_loss_pct: pct(mean(losses.map((t) => t.netReturn))),
    average_friction_pct: pct(mean(closed.map((t) => t.grossReturn - t.netReturn))),
    spy_buy_and_hold_pct: spyStart ? d6((spyEnd / spyStart - 1) * 100) : null, spy_max_drawdown_pct: d6(spyMaxDd * 100),
    exposure_rate_pct: curveSessions.length ? d6((exposed / curveSessions.length) * 100) : null, peak_concurrent_trades: peakConcurrent,
    average_scheduled_sessions: pct(mean(trades.map((t) => t.scheduledHorizon / 100))), average_actual_sessions: pct(mean(trades.map((t) => t.actualSessions / 100))),
    extended_trades: trades.filter((t) => t.extended).length, curve_start: firstEntry,
  };
  const bySetup: Record<string, Record<string, string | number | null>> = {};
  for (const setup of TECHNICAL_SETUPS) {
    const list = closed.filter((t) => t.setup === setup);
    const w = list.filter((t) => t.netReturn > 0), l = list.filter((t) => t.netReturn <= 0);
    const lw = -l.reduce((a, t) => a + t.netReturn, 0);
    bySetup[setup] = { trades: list.length, mean_net_pct: pct(mean(list.map((t) => t.netReturn))), profit_factor: lw > 0 ? d6(w.reduce((a, t) => a + t.netReturn, 0) / lw) : null };
  }
  for (const t of trades) records.push({ category: "holdings", key: t.key, payload: {
    methodology_version: cfg.methodologyVersion, setup: t.setup, ticker: t.ticker, company_role: t.role,
    signal_date: t.signalDate, entry_date: t.entryDate, entry_price: d6(t.entryOpen), initial_stop: d6(t.initialStop),
    scheduled_horizon_sessions: t.scheduledHorizon, actual_sessions: t.actualSessions, extended: t.extended,
    trend_extension_activation_date: t.activationDate, exit_date: t.exitDate, exit_price: t.exitPrice === null ? null : d6(t.exitPrice),
    exit_reason: t.exitReason, gross_return_pct: d6(t.grossReturn * 100), net_return_pct: d6(t.netReturn * 100),
    status: t.exitDate === null ? "open" : "closed", allocation: "independent_hypothetical_trade_no_cash_limit",
  } });
  records.push(...pnlRows);
  records.push({ category: "runs", key: `${cfg.key}:run`, payload: {
    methodology_version: cfg.methodologyVersion, start_date: cfg.startDate, end_date: cfg.endDate, sessions: sessions.length,
    universe_size: cfg.universe.length, universe_without_bars: missingUniverse, metrics, by_setup: bySetup, attrition,
    friction_model: `slippage ${cfg.slippagePerSide} per side; $0 commissions`,
    point_in_time: "signals at close t, entries at open t+1; learning uses only outcomes matured by close t; grades use prior sessions only",
    catalyst_strategies: "awaiting verified event-scoped exposure evidence; none executed",
    broker_orders: false,
  } });
  return { records, trades, metrics, attrition, bySetup, sessions: sessions.length, missingUniverse };
}
