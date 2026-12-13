import type { OwnHistory, SwingRules } from "../engine";
import { EVIDENCE_STATUS } from "../segments";
import { BYOB_FORMULA, BYOB_V1 } from "./byob";

type Ctx = ReturnType<typeof BYOB_V1.prepare>;
export const BYOB_V2_PRIOR = { wins: 2, trades: 5 } as const;
/** Own history with a starting assumption of 2 wins in 5 trades added, so two early losses can no longer make an entry mathematically impossible. */
export const smoothedHistory = (own: OwnHistory): OwnHistory => ({ ...own, n: own.n + BYOB_V2_PRIOR.trades, wins: own.wins + BYOB_V2_PRIOR.wins });

/** Candidate: V1 with the own-history factor smoothed. Suggested holds still come from real finished winners only. */
export const BYOB_V2: SwingRules<Ctx> = {
  ...BYOB_V1,
  key: "byob:walk-forward:v2", version: "byob-v2-smoothed-history",
  signal: (ctx, ti, si, own) => BYOB_V1.signal(ctx, ti, si, smoothedHistory(own)),
};

export const BYOB_V2_FORMULA = {
  ...BYOB_FORMULA, methodology_version: BYOB_V2.version, lifecycle: "v2_candidate_experimental", evidence_status: EVIDENCE_STATUS,
  formula: "Official: S = 0.25H + 0.20F + 0.15T + 0.10V + 0.10N + 0.10R + 0.10I. Tested here: S = (0.25H + 0.15T + 0.10V + 0.10R) / 0.60 from the first trade, with H smoothed",
  changes_from_v1: ["H = 100 x (own wins + 2) / (own closed trades + 5), used from the first trade instead of being left out until 2 trades have finished", "V1 could lock a stock out for good after two losses (H = 0 caps the score at 58.33, below the 60 needed); the smoothed H removes that"],
  factors: { ...BYOB_FORMULA.factors, H: "100 x (wins + 2) / (closed trades + 5), counting this researcher's own earlier closed trades in the same stock known at the signal close; the 2-in-5 starting assumption is a hypothesis, not a measured win rate" },
};
