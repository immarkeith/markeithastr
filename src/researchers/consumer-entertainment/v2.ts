import type { SwingRules } from "../engine";
import { marketAbove, rollMean } from "../indicators";
import { EVIDENCE_STATUS } from "../segments";
import { CE_FORMULA, CE_V1 } from "./ce";

type Ctx = ReturnType<typeof CE_V1.prepare> & { spySma200: Float64Array };
export const CE_V2_MONTHS = [5, 6, 7, 10, 11] as const;
/** Summer and pre-holiday run-up months, read from the signal date. A calendar hypothesis only: it is not evidence of spending or of any event. */
export const ceSeasonOpen = (date: string) => (CE_V2_MONTHS as readonly number[]).includes(Number(date.slice(5, 7)));

/** Candidate: V1 scoring, entered only in the seasonal months with SPY above its 200-session average, a wider first stop and a 12-session checkpoint. */
export const CE_V2: SwingRules<Ctx> = {
  ...CE_V1,
  key: "consumer-entertainment:walk-forward:v2", version: "consumer-entertainment-v2-seasonal-market-gate", initialStopAtr: 2.5,
  prepare(base) { return { ...CE_V1.prepare(base), spySma200: rollMean(base.market.series[base.mi]!.c, 200) }; },
  signal(ctx, ti, si, own) {
    const score = CE_V1.signal(ctx, ti, si, own);
    if (typeof score !== "number") return score;
    if (!ceSeasonOpen(ctx.base.market.sessions[si]!)) return "outside_seasonal_months";
    const above = marketAbove(ctx.base.market.series[ctx.base.mi]!.c, ctx.spySma200, si);
    return above === null ? "indicator_history_missing" : above ? score : "market_not_above_200_session_average";
  },
  checkpoint: () => ({ sessions: 12 }),
};

export const CE_V2_FORMULA = {
  ...CE_FORMULA, methodology_version: CE_V2.version, lifecycle: "v2_candidate_experimental", evidence_status: EVIDENCE_STATUS,
  changes_from_v1: ["entries only when the signal date falls in May, June, July, October or November", "no new entry unless SPY closed above its 200-session average at the signal close", "first stop widened from 2 to 2.5 x ATR14", "checkpoint moved from 1 calendar week to 12 trading sessions (a candidate, not the owner's starting checkpoint)"],
  filters: { ...CE_FORMULA.filters, signal_month_in: [...CE_V2_MONTHS], spy_close_above_200_session_average_at_signal: true },
  initial_stop: "entry - 2.5 x ATR14 at the signal close; gap opens fill at the open",
  checkpoint: "the 12th held session, counting the entry session; not a forced exit",
  data_limits: `${CE_FORMULA.data_limits}; the month filter is calendar seasonality only, with no demand, release or spending data behind it`,
};
