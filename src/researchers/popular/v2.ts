import type { SwingRules } from "../engine";
import { EVIDENCE_STATUS } from "../segments";
import { POPULAR_FORMULA, POPULAR_V1 } from "./popular";

type Ctx = ReturnType<typeof POPULAR_V1.prepare>;
export const POPULAR_V2_LIMITS = { maxSurge: 7, maxFiveSessionGain: 0.08 } as const;
/** Why a qualifying attention surge is skipped as already exhausted, or null when it is not. */
export function popularExhausted(surge: number, fiveSessionGain: number): string | null {
  if (surge > POPULAR_V2_LIMITS.maxSurge) return "attention_climax";
  if (fiveSessionGain > POPULAR_V2_LIMITS.maxFiveSessionGain) return "price_already_extended";
  return null;
}

const { exitSignal: _fadeExit, ...base } = POPULAR_V1;
void _fadeExit;
/** Candidate: V1 entries minus exhausted moves, a wider first stop, and no separate fading-attention exit; price-based stops and the checkpoint decide exits. */
export const POPULAR_V2: SwingRules<Ctx> = {
  ...base,
  key: "popular:walk-forward:v2", version: "popular-v2-emerging-attention", initialStopAtr: 2.5,
  signal(ctx, ti, si, own) {
    const score = POPULAR_V1.signal(ctx, ti, si, own);
    if (typeof score !== "number") return score;
    const s = ctx.base.market.series[ti]!, x = ctx.ind[ti]!, before = s.c[si - 5]!;
    if (Number.isNaN(before)) return "indicator_history_missing";
    return popularExhausted(x.dollar[si]! / x.avgDollar[si - 1]!, s.c[si]! / before - 1) ?? score;
  },
};

const { separate_exit: _separate, ...formula } = POPULAR_FORMULA;
void _separate;
export const POPULAR_V2_FORMULA = {
  ...formula, methodology_version: POPULAR_V2.version, lifecycle: "v2_candidate_experimental", evidence_status: EVIDENCE_STATUS,
  changes_from_v1: ["skips dollar-volume surges above 7 x the prior 20-session average", "skips stocks already up more than 8% over the last 5 sessions", "first stop widened from 2 to 2.5 x ATR14", "the separate fading-attention exit is removed; the exit score is no longer used"],
  filters: { ...POPULAR_FORMULA.filters, max_dollar_volume_surge: POPULAR_V2_LIMITS.maxSurge, max_5_session_return: POPULAR_V2_LIMITS.maxFiveSessionGain },
  initial_stop: "entry - 2.5 x ATR14 at the signal close; gap opens fill at the open",
};
