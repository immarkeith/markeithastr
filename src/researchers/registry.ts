import type { Market } from "./market";
import type { CurvePoint, ResearchTrade } from "./curve";
import type { Snapshot } from "../sports-research/storage";
import { runSwingReplay } from "./engine";
import type { Observe } from "./universal/audits";
import { SPIKE_V1, runSpikeReplay } from "./short-term/spike";
import { CE_FORMULA, CE_V1 } from "./consumer-entertainment/ce";
import { BYOB_FORMULA, BYOB_V1 } from "./byob/byob";
import { LONG_TERM_FORMULA, LONG_TERM_V1 } from "./long-term/long-term";
import { POPULAR_FORMULA, POPULAR_V1 } from "./popular/popular";
import { DAY2DAY_FORMULA, DAY2DAY_V1, runDay2DayReplay } from "./day-2-day/day2day";
import { DAY2DAY_V2, DAY2DAY_V2_FORMULA, runDay2DayReversalReplay } from "./day-2-day/v2";
import { SPIKE_V2, SPIKE_V2_FORMULA } from "./short-term/v2";
import { BYOB_V2, BYOB_V2_FORMULA } from "./byob/v2";
import { LONG_TERM_V2, LONG_TERM_V2_FORMULA } from "./long-term/v2";
import { POPULAR_V2, POPULAR_V2_FORMULA } from "./popular/v2";
import { CE_V2, CE_V2_FORMULA } from "./consumer-entertainment/v2";

export interface ReplayResult { trades: ResearchTrade[]; attrition: Record<string, number>; points: CurvePoint[]; metrics: Snapshot; universeMissing?: string[] }
export interface ResearcherDef {
  name: string; key: string; version: string; marketTicker: string;
  formula: Snapshot; pointInTime: string;
  /** Set on a later version: the registry id of the saved baseline it is compared with. */
  candidateOf?: string;
  /** Stocks this researcher looks at; null = whole stored market. */
  universe: readonly string[] | null;
  /** `observe` only listens to each decision (for the daily audits); results are identical with or without it. */
  run(market: Market, observe?: Observe): ReplayResult;
}

const cfg = SPIKE_V1;
const sameSessionPointInTime = "decisions at the open of session t use closes and indicators through t-1 plus the opening prices of t";
const swingPointInTime = "signals at close t use sessions <= t; entries at open t+1; own-history inputs and learned checkpoints use only this researcher's trades already closed by close t";

/** Every researcher after Sports. Keys are permanent: a changed rule is a new version and a new key. */
export const RESEARCHERS: Record<string, ResearcherDef> = {
  "short-term-spike": {
    name: "Short-Term Spike Researcher", key: cfg.key, version: cfg.version, marketTicker: cfg.marketTicker,
    pointInTime: "signals at close t use sessions <= t; entries at open t+1; H uses only this researcher's trades already closed by close t",
    universe: null, run: (market, observe) => runSpikeReplay(market, cfg, observe),
    formula: {
      researcher: "Short-Term Spike Researcher", methodology_version: cfg.version, lifecycle: "starter_baseline_hypothesis",
      formula: "S = 0.30M + 0.25V + 0.20H + 0.15B + 0.10R, each factor on 0-100",
      weights: { ...cfg.weights },
      factors: {
        M: "clip(((close/close[-3]-1) - 0.3*(close/close[-10]-1)) / 0.10 * 100)",
        V: "clip((volume / 20-session average volume including today) / 3 * 100)",
        H: "percentage of this researcher's own earlier closed trades in the same stock that were net winners, known at the signal close; with fewer than the minimum it is omitted and S = (0.30M+0.25V+0.15B+0.10R)/0.80",
        B: "100 * (0.5 * position of close in the 20-session high-low range + 0.5 * position of close in the day's range)",
        R: "clip(((5-session return - SPY 5-session return) + 0.05) / 0.15 * 100)",
      },
      filters: { min_price: cfg.minPrice, min_volume: cfg.minVolume, min_relative_volume: cfg.minRelativeVolume, min_atr_pct: cfg.minAtrPct, min_momentum_acceleration: cfg.minMomentumAcceleration, close_above_open: true, no_suspected_split_within_sessions: cfg.splitLookbackSessions },
      score_threshold: cfg.scoreThreshold, min_prior_outcomes_for_H: cfg.minPriorOutcomes,
      entry: "next session open after the signal close; every qualifier is an independent hypothetical trade; no cash or slot limits; one open trade per stock",
      initial_stop: `entry - ${cfg.initialStopAtr} x 14-session average true range at the signal close; gap opens fill at the open`,
      checkpoint: `first session on or after entry date + ${cfg.checkpointCalendarDays} calendar days; not a forced exit`,
      extension: `in profit and close at or above its 5-session average: hold on, stop immediately raised to max(prior stop, entry x ${cfg.breakevenLock}, highest high - ${cfg.extensionStopAtr} x ATR14) and only ever raised afterwards; otherwise exit at the next session open`,
      friction: `${cfg.slippagePerSide} slippage per side; $0 commissions`,
      atr: "simple 14-session average of true range", warmup_sessions: cfg.warmupSessions,
      data_limits: "daily raw unadjusted bars only; intraday order of stop and high is unknown, stops are assumed to trigger when the session low reaches them; no news, float or sector inputs in V1",
      broker_orders: false,
    },
  },
  "consumer-entertainment": { name: "Consumer & Entertainment Researcher", key: CE_V1.key, version: CE_V1.version, marketTicker: CE_V1.marketTicker, formula: CE_FORMULA, pointInTime: swingPointInTime, universe: CE_V1.universe, run: (m, observe) => runSwingReplay(m, CE_V1, observe) },
  "byob": { name: "BYOB Researcher", key: BYOB_V1.key, version: BYOB_V1.version, marketTicker: BYOB_V1.marketTicker, formula: BYOB_FORMULA, pointInTime: swingPointInTime, universe: BYOB_V1.universe, run: (m, observe) => runSwingReplay(m, BYOB_V1, observe) },
  "long-term": { name: "Long-Term Researcher", key: LONG_TERM_V1.key, version: LONG_TERM_V1.version, marketTicker: LONG_TERM_V1.marketTicker, formula: LONG_TERM_FORMULA, pointInTime: swingPointInTime, universe: LONG_TERM_V1.universe, run: (m, observe) => runSwingReplay(m, LONG_TERM_V1, observe) },
  "popular": { name: "Popular Researcher", key: POPULAR_V1.key, version: POPULAR_V1.version, marketTicker: POPULAR_V1.marketTicker, formula: POPULAR_FORMULA, pointInTime: swingPointInTime, universe: POPULAR_V1.universe, run: (m, observe) => runSwingReplay(m, POPULAR_V1, observe) },
  "day-2-day": { name: "Day-2-Day Researcher", key: DAY2DAY_V1.key, version: DAY2DAY_V1.version, marketTicker: DAY2DAY_V1.marketTicker, formula: DAY2DAY_FORMULA, universe: null, run: (m, observe) => runDay2DayReplay(m, DAY2DAY_V1, observe),
    pointInTime: "decisions at the open of session t use closes and indicators through t-1 plus the opening prices of t; own-history inputs use only trades finished by close t-1" },
  // Version 2 candidates: new keys beside the saved baselines, never replacements for them.
  "day-2-day-v2": { name: "Day-2-Day Researcher", key: DAY2DAY_V2.key, version: DAY2DAY_V2.version, marketTicker: DAY2DAY_V2.marketTicker, formula: DAY2DAY_V2_FORMULA, pointInTime: sameSessionPointInTime, candidateOf: "day-2-day", universe: null, run: (m, observe) => runDay2DayReversalReplay(m, DAY2DAY_V2, observe) },
  "short-term-spike-v2": { name: "Short-Term Spike Researcher", key: SPIKE_V2.key, version: SPIKE_V2.version, marketTicker: SPIKE_V2.marketTicker, formula: SPIKE_V2_FORMULA, pointInTime: swingPointInTime, candidateOf: "short-term-spike", universe: SPIKE_V2.universe, run: (m, observe) => runSwingReplay(m, SPIKE_V2, observe) },
  "byob-v2": { name: "BYOB Researcher", key: BYOB_V2.key, version: BYOB_V2.version, marketTicker: BYOB_V2.marketTicker, formula: BYOB_V2_FORMULA, pointInTime: swingPointInTime, candidateOf: "byob", universe: BYOB_V2.universe, run: (m, observe) => runSwingReplay(m, BYOB_V2, observe) },
  "long-term-v2": { name: "Long-Term Researcher", key: LONG_TERM_V2.key, version: LONG_TERM_V2.version, marketTicker: LONG_TERM_V2.marketTicker, formula: LONG_TERM_V2_FORMULA, pointInTime: swingPointInTime, candidateOf: "long-term", universe: LONG_TERM_V2.universe, run: (m, observe) => runSwingReplay(m, LONG_TERM_V2, observe) },
  "popular-v2": { name: "Popular Researcher", key: POPULAR_V2.key, version: POPULAR_V2.version, marketTicker: POPULAR_V2.marketTicker, formula: POPULAR_V2_FORMULA, pointInTime: swingPointInTime, candidateOf: "popular", universe: POPULAR_V2.universe, run: (m, observe) => runSwingReplay(m, POPULAR_V2, observe) },
  "consumer-entertainment-v2": { name: "Consumer & Entertainment Researcher", key: CE_V2.key, version: CE_V2.version, marketTicker: CE_V2.marketTicker, formula: CE_V2_FORMULA, pointInTime: swingPointInTime, candidateOf: "consumer-entertainment", universe: CE_V2.universe, run: (m, observe) => runSwingReplay(m, CE_V2, observe) },
};
