import type { SwingRules } from "../engine";
import { marketAbove, rollMean } from "../indicators";
import { EVIDENCE_STATUS } from "../segments";
import { LONG_TERM_FORMULA, LONG_TERM_V1 } from "./long-term";

type Ctx = ReturnType<typeof LONG_TERM_V1.prepare> & { spySma200: Float64Array };

/** Candidate: V1 with a wider first stop and no new entries while SPY closes at or below its 200-session average. The 3-calendar-month checkpoint is unchanged. */
export const LONG_TERM_V2: SwingRules<Ctx> = {
  ...LONG_TERM_V1,
  key: "long-term:walk-forward:v2", version: "long-term-v2-wider-stop-market-gate", initialStopAtr: 3.5,
  prepare(base) { return { ...LONG_TERM_V1.prepare(base), spySma200: rollMean(base.market.series[base.mi]!.c, 200) }; },
  signal(ctx, ti, si, own) {
    const score = LONG_TERM_V1.signal(ctx, ti, si, own);
    if (typeof score !== "number") return score;
    const above = marketAbove(ctx.base.market.series[ctx.base.mi]!.c, ctx.spySma200, si);
    return above === null ? "indicator_history_missing" : above ? score : "market_not_above_200_session_average";
  },
};

export const LONG_TERM_V2_FORMULA = {
  ...LONG_TERM_FORMULA, methodology_version: LONG_TERM_V2.version, lifecycle: "v2_candidate_experimental", evidence_status: EVIDENCE_STATUS,
  changes_from_v1: ["first stop widened from 2.5 to 3.5 x ATR14", "no new entry unless SPY closed above its 200-session average at the signal close"],
  filters: { ...LONG_TERM_FORMULA.filters, spy_close_above_200_session_average_at_signal: true },
  initial_stop: "entry - 3.5 x ATR14 at the signal close; gap opens fill at the open",
};
