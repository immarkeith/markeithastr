import type { SwingBase, SwingRules } from "../engine";
import { perTicker, ret, rollMean, rsi14 } from "../indicators";
import { EVIDENCE_STATUS } from "../segments";

interface Ind { rsi: Float64Array; ret20: Float64Array; avgVol: Float64Array; sma5: Float64Array }
interface Ctx { base: SwingBase; ind: Array<Ind | null> }
export const SPIKE_V2_LIMITS = { minPrice: 5, minAverageVolume: 100_000, maxRsi: 30, maxReturn20: -0.15, minRelativeVolume: 1.5 } as const;
/** Oversold recovery setup: deeply sold off, RSI under 30, and a volume surge against the prior 20 sessions. */
export const oversoldRecovery = (rsi: number, return20: number, relativeVolume: number) =>
  rsi < SPIKE_V2_LIMITS.maxRsi && return20 < SPIKE_V2_LIMITS.maxReturn20 && relativeVolume > SPIKE_V2_LIMITS.minRelativeVolume;

/** Candidate: a different setup from V1 (oversold recovery instead of upward acceleration) with V1's stops and 3-calendar-day checkpoint. */
export const SPIKE_V2: SwingRules<Ctx> = {
  key: "short-term-spike:walk-forward:v2", version: "short-term-spike-v2-oversold-recovery", marketTicker: "SPY",
  universe: null, warmupSessions: 30, slippagePerSide: 0.0005, splitLookbackSessions: 20,
  initialStopAtr: 2, extensionStopAtr: 1.2, breakevenLock: 1.001,
  prepare(base) {
    return { base, ind: perTicker(base.market, base.active, (s) => ({ rsi: rsi14(s.c), ret20: ret(s.c, 20), avgVol: rollMean(s.v, 20), sma5: rollMean(s.c, 5) })) };
  },
  signal(ctx, ti, si) {
    const s = ctx.base.market.series[ti]!, x = ctx.ind[ti]!, c = s.c[si]!;
    // Normal volume is the 20 sessions before today, so today's surge is not measured against itself.
    const rsi = x.rsi[si]!, r20 = x.ret20[si]!, normal = x.avgVol[si - 1]!;
    if ([rsi, r20, normal].some(Number.isNaN)) return "indicator_history_missing";
    if (c < SPIKE_V2_LIMITS.minPrice || normal < SPIKE_V2_LIMITS.minAverageVolume) return "liquidity_filter";
    return oversoldRecovery(rsi, r20, s.v[si]! / normal) ? 100 - rsi : "no_oversold_recovery_setup";
  },
  checkpoint: () => ({ calendarDays: 3 }),
  healthy(ctx, ti, k, entryPrice) {
    const c = ctx.base.market.series[ti]!.c[k]!, avg = ctx.ind[ti]!.sma5[k]!;
    return Number.isNaN(avg) ? null : c > entryPrice && c >= avg;
  },
};

export const SPIKE_V2_FORMULA = {
  researcher: "Short-Term Spike Researcher", methodology_version: SPIKE_V2.version, lifecycle: "v2_candidate_experimental", evidence_status: EVIDENCE_STATUS,
  formula: "Setup gate, not a weighted score: RSI14 < 30 and 20-session return < -15% and volume > 1.5 x its prior 20-session average. The recorded score is 100 - RSI14 and is not used to rank or filter",
  changes_from_v1: ["replaces V1's upward-acceleration score with an oversold recovery setup", "V1's weighted factors (M, V, H, B, R) are not used; own history is not an input", "price at least $5 and prior 20-session average volume at least 100,000"],
  factors: { rsi14: "100 - 100 / (1 + average gain / average loss) over the last 14 close-to-close changes, simple averages", return20: "close / close 20 sessions earlier - 1", relative_volume: "volume / average volume of the prior 20 sessions" },
  universe: "whole stored market",
  filters: { min_price: SPIKE_V2_LIMITS.minPrice, min_prior_average_volume: SPIKE_V2_LIMITS.minAverageVolume, max_rsi14: SPIKE_V2_LIMITS.maxRsi, max_20_session_return: SPIKE_V2_LIMITS.maxReturn20, min_relative_volume: SPIKE_V2_LIMITS.minRelativeVolume, no_suspected_split_within_sessions: SPIKE_V2.splitLookbackSessions },
  entry: "next session open after the signal close; every qualifier is an independent hypothetical trade; no cash or slot limits; one open trade per stock",
  initial_stop: "entry - 2 x ATR14 at the signal close; gap opens fill at the open",
  checkpoint: "first session on or after entry date + 3 calendar days; not a forced exit",
  extension: "in profit and close at or above its 5-session average: hold on, stop raised at once to max(prior stop, entry x 1.001, highest high - 1.2 x ATR14) and only ever raised afterwards; otherwise sold at the next open",
  friction: "0.0005 slippage per side; $0 commissions", atr: "simple 14-session average of true range", warmup_sessions: SPIKE_V2.warmupSessions,
  data_limits: "daily raw unadjusted bars only; a 15% fall in 20 sessions can be a corporate action or a failing company, and only suspected splits are screened out; no news inputs",
  broker_orders: false,
};
