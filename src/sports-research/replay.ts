import { addUtcDays, assertDateString } from "../market-data/calendar";
import type { DailyBar } from "../market-data/types";
import type { ReplayCandidate, ReplayConfig, ReplayEvent, ReplayRecord, ReplayResult, StudyControls } from "./backtest-types";
import { barsByTicker, computeStudy, knownAtr, knownVolumeRatio, nullableDecimal } from "./event-study";
import { evaluateV0, resolveContext } from "./formula-v0";
import type { Snapshot } from "./storage";

const SCALE = 1_000_000n;
const ZERO = 0n;

function micros(value: number | string): bigint {
  const text = typeof value === "number" ? value.toFixed(6) : value;
  if (!/^-?\d+(?:\.\d+)?$/.test(text)) throw new Error(`Invalid decimal: ${text}`);
  const negative = text.startsWith("-");
  const unsigned = negative ? text.slice(1) : text;
  const [whole, fraction = ""] = unsigned.split(".");
  if (fraction.length > 6) throw new Error(`More than six decimal places: ${text}`);
  const result = BigInt(whole ?? "0") * SCALE + BigInt(fraction.padEnd(6, "0"));
  return negative ? -result : result;
}

function decimal(value: bigint): string {
  const negative = value < ZERO;
  const absolute = negative ? -value : value;
  const whole = absolute / SCALE;
  const fraction = String(absolute % SCALE).padStart(6, "0");
  return `${negative ? "-" : ""}${whole}.${fraction}`;
}

function multiply(quantity: bigint, price: bigint): bigint {
  return quantity * price / SCALE;
}

function eventMap(config: ReplayConfig): Map<string, ReplayEvent> {
  return new Map(config.events.map((event) => [event.key, event]));
}

function validateConfig(config: ReplayConfig): void {
  assertDateString(config.startDate, "replay start");
  assertDateString(config.endDate, "replay end");
  if (config.startDate > config.endDate || config.atrSessions < 2 || config.atrStopMultiple <= 0 || config.baselineWindows < 1 || config.matchedWindows < 1) throw new Error("Invalid replay methodology");
  if (micros(config.startingCash) <= ZERO) throw new Error("Starting cash must be positive");
  const events = eventMap(config);
  const candidateKeys = new Set<string>();
  for (const candidate of config.candidates) {
    const event = events.get(candidate.eventKey);
    if (!event || candidateKeys.has(candidate.key) || candidate.peers.length === 0 || candidate.peers.includes(candidate.ticker)) throw new Error("Invalid or duplicate replay candidate");
    candidateKeys.add(candidate.key);
    assertDateString(candidate.relationshipAnnouncedDate, "relationship announcement");
    assertDateString(candidate.exposureValidFrom, "exposure start");
    if (candidate.exposureValidTo) assertDateString(candidate.exposureValidTo, "exposure end");
    if (candidate.parentEvidenceStatus !== "verified" && candidate.parentEvidenceStatus !== "unverified_missing") throw new Error("Parent evidence status required");
    if (candidate.exposureEvidenceStatus !== "verified" && candidate.exposureEvidenceStatus !== "unverified_missing") throw new Error("Exposure evidence status required");
    if (candidate.relationshipAnnouncedDate > event.occurredDate || candidate.exposureValidFrom > event.occurredDate || (candidate.exposureValidTo !== null && candidate.exposureValidTo <= event.occurredDate)) {
      // Keep the candidate visible as an evaluation, but it can never qualify for this event.
      continue;
    }
  }
}

interface Position {
  candidate: ReplayCandidate;
  event: ReplayEvent;
  quantity: bigint;
  entryDate: string;
  entryPrice: bigint;
  stopPrice: bigint;
  atr: number;
  horizon: number;
  exitDate: string;
  previousMark: bigint;
  peakClose: number;
  trailingWouldExitDate: string | null;
}

interface Decision {
  candidate: ReplayCandidate;
  event: ReplayEvent;
  evaluation: ReturnType<typeof evaluateV0>;
  eligibilityReason: string | null;
  study: StudyControls;
}

function eligibility(candidate: ReplayCandidate, event: ReplayEvent): string | null {
  if (candidate.relationshipAnnouncedDate > event.occurredDate) return "relationship_not_yet_announced";
  if (candidate.exposureValidFrom > event.occurredDate) return "exposure_not_yet_effective";
  if (candidate.exposureValidTo !== null && candidate.exposureValidTo <= event.occurredDate) return "exposure_expired";
  if (candidate.parentEvidenceStatus !== "verified") return "parent_or_ticker_evidence_unverified_missing";
  if (candidate.exposureEvidenceStatus !== "verified") return "event_scope_or_operative_exposure_unverified_missing";
  return null;
}

/** Deterministic, append-only replay. All outcomes are mathematical; no broker client is accepted or imported. */
export function runReplay(config: ReplayConfig, bars: DailyBar[]): ReplayResult {
  validateConfig(config);
  const series = barsByTicker(bars);
  const sessions = (series.get(config.marketTicker) ?? []).map((bar) => bar.bar_date).filter((date) => date >= config.startDate && date <= config.endDate);
  if (sessions.length === 0) throw new Error("Market benchmark has no replay sessions");
  const events = eventMap(config);
  const entryDates = new Map<string, ReplayCandidate[]>();
  for (const candidate of config.candidates) {
    const event = events.get(candidate.eventKey);
    if (!event) continue;
    const entryDate = sessions.find((date) => date > event.occurredDate);
    if (!entryDate) continue; // Recorded below as unresolved when the event has no following session in range.
    const list = entryDates.get(entryDate) ?? [];
    list.push(candidate);
    entryDates.set(entryDate, list);
  }
  const allEventEntryDates = new Set(entryDates.keys());
  const studies = new Map<string, StudyControls>();
  const records: ReplayRecord[] = [];
  const decisions = new Map<string, Decision>();
  const history = new Map<string, Array<{ abnormal_return: number; abnormal_volume: number; maturity: string }>>();
  let capitalConstrained = 0;
  let signals = 0;

  for (const candidate of config.candidates) {
    const event = events.get(candidate.eventKey);
    if (!event) throw new Error("Candidate event missing");
    const entryDate = sessions.find((date) => date > event.occurredDate);
    const baseStudy = entryDate ? computeStudy(config, candidate, entryDate, resolveContext(candidate.role).horizon_sessions, series, allEventEntryDates) : null;
    const study = baseStudy ?? {
      status: "unresolved" as const, missing: ["no_completed_entry_session_after_event"], rawReturn: null,
      marketReturn: null, peerReturn: null, ownNormalReturn: null, matchedNonEventReturn: null,
      marketAdjustedReturn: null, peerAdjustedReturn: null, ownNormalAdjustedReturn: null, matchedAdjustedReturn: null,
      entryVolumeRatio: null, atr: null, maturityDate: null,
    };
    studies.set(candidate.key, study);
    const prior = (history.get(`${candidate.ticker}|${event.league}|${event.stage}`) ?? []).filter((item) => !entryDate || item.maturity < entryDate);
    const params = resolveContext(candidate.role);
    const volume = entryDate ? knownVolumeRatio(series.get(candidate.ticker) ?? [], entryDate) : null;
    const evaluation = entryDate ? evaluateV0(params, prior.map(({ abnormal_return, abnormal_volume }) => ({ abnormal_return, abnormal_volume })), volume) : {
      outcome: "no_signal" as const, reason: "no completed entry session after event", confidence: null,
      components: {}, params, horizon_sessions: null,
    };
    const reason = eligibility(candidate, event);
    decisions.set(candidate.key, { candidate, event, evaluation, eligibilityReason: reason, study });
    if (evaluation.outcome === "signal" && reason === null) signals++;
    if (study.status === "resolved" && study.maturityDate && study.marketAdjustedReturn !== null && study.entryVolumeRatio !== null) {
      const key = `${candidate.ticker}|${event.league}|${event.stage}`;
      history.set(key, [...(history.get(key) ?? []), { abnormal_return: study.marketAdjustedReturn, abnormal_volume: study.entryVolumeRatio, maturity: study.maturityDate }].sort((a, b) => a.maturity.localeCompare(b.maturity)));
    }
  }

  for (const candidate of config.candidates) {
    const decision = decisions.get(candidate.key);
    if (!decision) throw new Error("Decision missing");
    const { event, evaluation } = decision;
    const entryDate = sessions.find((date) => date > event.occurredDate) ?? null;
    records.push({ category: "evaluations", key: `${config.key}:evaluation:${candidate.key}`, payload: {
      methodology_version: config.methodologyVersion, candidate_key: candidate.key, event_key: event.key,
      event_name: event.name, league: event.league, stage: event.stage, occurred_date: event.occurredDate,
      entry_date: entryDate, ticker: candidate.ticker, company_role: candidate.role, relationship_key: candidate.relationshipKey,
      decision_basis: "first_completed_session_open_after_event_occurrence",
      event_schedule_availability: event.availabilityStatus,
      relationship_announced_date: candidate.relationshipAnnouncedDate,
      exposure_valid_from: candidate.exposureValidFrom, exposure_valid_to: candidate.exposureValidTo,
      parent_evidence_status: candidate.parentEvidenceStatus, exposure_evidence_status: candidate.exposureEvidenceStatus,
      eligibility: decision.eligibilityReason ?? "eligible", outcome: evaluation.outcome,
      reason: evaluation.reason, confidence: evaluation.confidence, components: evaluation.components,
      horizon_sessions: evaluation.horizon_sessions, execution_status: "pending_portfolio_replay",
    } });
    records.push({ category: "components", key: `${config.key}:study:${candidate.key}`, payload: {
      methodology_version: config.methodologyVersion, candidate_key: candidate.key, event_key: event.key, ticker: candidate.ticker,
      status: decision.study.status, missing: decision.study.missing,
      raw_return: nullableDecimal(decision.study.rawReturn), market_return: nullableDecimal(decision.study.marketReturn),
      peer_return: nullableDecimal(decision.study.peerReturn), own_normal_return: nullableDecimal(decision.study.ownNormalReturn),
      matched_non_event_return: nullableDecimal(decision.study.matchedNonEventReturn),
      market_adjusted_return: nullableDecimal(decision.study.marketAdjustedReturn),
      peer_adjusted_return: nullableDecimal(decision.study.peerAdjustedReturn),
      own_normal_adjusted_return: nullableDecimal(decision.study.ownNormalAdjustedReturn),
      matched_non_event_adjusted_return: nullableDecimal(decision.study.matchedAdjustedReturn),
      entry_volume_ratio: nullableDecimal(decision.study.entryVolumeRatio), atr: nullableDecimal(decision.study.atr),
      maturity_date: decision.study.maturityDate, earnings_news_confounders: "unverified_missing",
      attribution: "association_only_not_causation",
    } });
  }

  let cash = micros(config.startingCash);
  let previousEquity = cash;
  const open = new Map<string, Position>();
  let executed = 0;
  let processedCandidates = 0;
  let pnlDays = 0;

  for (const date of sessions) {
    const contributions = new Map<string, bigint>();
    const addContribution = (candidate: ReplayCandidate, value: bigint) => {
      const key = `${candidate.ticker}|${candidate.eventKey}`;
      contributions.set(key, (contributions.get(key) ?? ZERO) + value);
    };
    const closePosition = (key: string, position: Position, exitPrice: bigint, exitDate: string, reason: string) => {
      const proceeds = multiply(position.quantity, exitPrice);
      cash += proceeds;
      addContribution(position.candidate, proceeds - position.previousMark);
      records.push({ category: "holdings", key: `${config.key}:exit:${key}`, payload: {
        methodology_version: config.methodologyVersion, holding_key: `${config.key}:holding:${key}`,
        candidate_key: position.candidate.key, event_key: position.event.key, ticker: position.candidate.ticker,
        exit_date: exitDate, exit_price: decimal(exitPrice), exit_reason: reason,
        proceeds: decimal(proceeds), realized_pnl: decimal(proceeds - multiply(position.quantity, position.entryPrice)),
        trailing_momentum_exit_observed_at: position.trailingWouldExitDate,
        trailing_momentum_execution: "recorded_separately_not_active",
      } });
      open.delete(key);
    };

    // Open exits happen before new open entries. Gap stops fill at the actual open, never at the stop.
    for (const [key, position] of [...open]) {
      const bar = (series.get(position.candidate.ticker) ?? []).find((item) => item.bar_date === date);
      if (!bar) continue;
      const openPrice = micros(bar.open);
      if (openPrice <= position.stopPrice) closePosition(key, position, openPrice, date, "atr_gap_down_open");
      else if (date >= position.exitDate) closePosition(key, position, openPrice, date, "research_horizon_open");
    }

    const todays = (entryDates.get(date) ?? []).sort((a, b) => a.key.localeCompare(b.key));
    const qualified: Decision[] = [];
    for (const candidate of todays) {
      processedCandidates++;
      const decision = decisions.get(candidate.key);
      if (!decision) throw new Error("Candidate decision missing");
      let executionStatus = "not_qualified";
      if (decision.evaluation.outcome === "signal" && decision.eligibilityReason === null) {
        const own = series.get(candidate.ticker) ?? [];
        const entry = own.find((bar) => bar.bar_date === date);
        const atr = knownAtr(own, date, config.atrSessions);
        if (!entry || atr === null || atr <= 0) executionStatus = "qualified_unexecuted_missing_entry_or_atr";
        else qualified.push(decision);
      }
      const evaluationRecord = records.find((record) => record.key === `${config.key}:evaluation:${candidate.key}`);
      if (evaluationRecord) evaluationRecord.payload["execution_status"] = executionStatus;
    }
    const allocation = qualified.length ? cash / BigInt(qualified.length) : ZERO;
    for (const decision of qualified) {
      const { candidate, event, evaluation } = decision;
      const entry = (series.get(candidate.ticker) ?? []).find((bar) => bar.bar_date === date);
      const atr = knownAtr(series.get(candidate.ticker) ?? [], date, config.atrSessions);
      const evaluationRecord = records.find((record) => record.key === `${config.key}:evaluation:${candidate.key}`);
      if (!entry || atr === null || allocation <= ZERO) {
        capitalConstrained++;
        if (evaluationRecord) evaluationRecord.payload["execution_status"] = "qualified_unexecuted_capital_constraint";
        continue;
      }
      const entryPrice = micros(entry.open);
      const quantity = allocation * SCALE / entryPrice;
      const cost = multiply(quantity, entryPrice);
      if (quantity <= ZERO || cost > cash) {
        capitalConstrained++;
        if (evaluationRecord) evaluationRecord.payload["execution_status"] = "qualified_unexecuted_capital_constraint";
        continue;
      }
      const horizon = evaluation.horizon_sessions;
      if (horizon === null) throw new Error("Qualified candidate has no horizon");
      const exitIndex = sessions.indexOf(date) + horizon;
      const exitDate = sessions[exitIndex] ?? addUtcDays(config.endDate, 1);
      const stopPrice = entryPrice - micros(atr * config.atrStopMultiple);
      cash -= cost;
      const position: Position = {
        candidate, event, quantity, entryDate: date, entryPrice, stopPrice, atr, horizon, exitDate,
        previousMark: cost, peakClose: entry.close, trailingWouldExitDate: null,
      };
      open.set(candidate.key, position);
      executed++;
      if (evaluationRecord) evaluationRecord.payload["execution_status"] = "executed";
      records.push({ category: "holdings", key: `${config.key}:holding:${candidate.key}`, payload: {
        methodology_version: config.methodologyVersion, candidate_key: candidate.key, event_key: event.key,
        event_name: event.name, ticker: candidate.ticker, company_role: candidate.role,
        entry_date: date, entry_price: decimal(entryPrice), quantity: decimal(quantity), cost: decimal(cost),
        atr: atr.toFixed(10), atr_multiple: config.atrStopMultiple.toFixed(4), stop_price: decimal(stopPrice),
        expected_exit_date: exitDate, status: "open", allocation_method: "equal_available_cash_across_all_qualifiers",
        trailing_momentum_execution: "recorded_separately_not_active",
      } });
    }

    // Intraday stops cannot fund same-open entries. A touch fills at stop; a gap was handled above.
    for (const [key, position] of [...open]) {
      if (position.entryDate === date && !open.has(key)) continue;
      const bar = (series.get(position.candidate.ticker) ?? []).find((item) => item.bar_date === date);
      if (!bar || micros(bar.open) <= position.stopPrice) continue;
      if (micros(bar.low) <= position.stopPrice) closePosition(key, position, position.stopPrice, date, "atr_stop_touch");
    }

    let equity = cash;
    for (const position of open.values()) {
      const own = series.get(position.candidate.ticker) ?? [];
      const bar = own.find((item) => item.bar_date === date);
      const close = bar?.close;
      if (close === undefined) {
        equity += position.previousMark;
        continue;
      }
      if (close > position.peakClose) position.peakClose = close;
      if (position.trailingWouldExitDate === null && close < position.peakClose - config.atrStopMultiple * position.atr) position.trailingWouldExitDate = date;
      const mark = multiply(position.quantity, micros(close));
      equity += mark;
      addContribution(position.candidate, mark - position.previousMark);
      position.previousMark = mark;
    }
    const dailyPnl = equity - previousEquity;
    const byTicker: Record<string, string> = {};
    const byEvent: Record<string, string> = {};
    for (const [key, value] of contributions) {
      const [ticker, eventKey] = key.split("|");
      if (!ticker || !eventKey) continue;
      byTicker[ticker] = decimal(micros(byTicker[ticker] ?? "0") + value);
      byEvent[eventKey] = decimal(micros(byEvent[eventKey] ?? "0") + value);
    }
    if (executed > 0) {
      pnlDays++;
      records.push({ category: "pnl", key: `${config.key}:pnl:${date}`, payload: {
        methodology_version: config.methodologyVersion, bar_date: date, starting_cash: config.startingCash,
        cash: decimal(cash), equity: decimal(equity), daily_pnl: decimal(dailyPnl), cumulative_pnl: decimal(equity - micros(config.startingCash)),
        open_positions: open.size, by_ticker: byTicker, by_event: byEvent,
        execution_model: "open_entries; gap_open_or_stop_touch_exits; close_marks",
      } });
    }
    previousEquity = equity;
  }

  const unresolvedStudies = [...studies.values()].filter((study) => study.status === "unresolved").length;
  records.push({ category: "runs", key: `${config.key}:run`, payload: {
    methodology_version: config.methodologyVersion, start_date: config.startDate, end_date: config.endDate,
    starting_cash: config.startingCash, market_ticker: config.marketTicker,
    sessions: sessions.length, candidates_evaluated: config.candidates.length, candidates_with_entry: processedCandidates,
    signals, executed, pnl_days: pnlDays, capital_constrained: capitalConstrained, unresolved_studies: unresolvedStudies, open_holdings: open.size,
    final_equity: decimal(previousEquity), final_pnl: decimal(previousEquity - micros(config.startingCash)),
    point_in_time: "post_event_next_session_open; only matured_prior_reactions; no_future_bars_in_decisions",
    missing_data_policy: "explicit_unresolved_never_nonexistent", broker_orders: false,
  } });
  return { records, counts: { sessions: sessions.length, candidates: config.candidates.length, signals, executed, capitalConstrained, unresolvedStudies, openHoldings: open.size } };
}
