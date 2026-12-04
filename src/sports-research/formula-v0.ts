/**
 * Version 0: simple, explainable baseline. Context resolves Company Role → League → Event;
 * a child inherits every parent value and overrides only what it explicitly supplies.
 * Missing prices or insufficient history produce a no-signal outcome, never a forced pick.
 */
export type CompanyRole = "broadcaster" | "apparel" | "betting" | "venue" | "sponsor";

export interface Params {
  role_weight: number;          // company exposure to the event
  stage_weight: number;         // event significance
  min_history: number;          // prior reactions required before scoring
  min_confidence: number;       // threshold for a mathematical holding candidate
  horizon_sessions: number;     // researcher-owned holding period
}
export type Override = Partial<Params> & { evidence?: string };

export const V0_ROLE_BASELINES: Record<CompanyRole, Params> = {
  broadcaster: { role_weight: 1, stage_weight: 1, min_history: 3, min_confidence: 0.6, horizon_sessions: 3 },
  apparel:     { role_weight: 1, stage_weight: 1, min_history: 3, min_confidence: 0.6, horizon_sessions: 5 },
  betting:     { role_weight: 1, stage_weight: 1, min_history: 3, min_confidence: 0.6, horizon_sessions: 2 },
  venue:       { role_weight: 1, stage_weight: 1, min_history: 3, min_confidence: 0.6, horizon_sessions: 3 },
  sponsor:     { role_weight: 1, stage_weight: 1, min_history: 3, min_confidence: 0.6, horizon_sessions: 3 },
};

export function resolveContext(role: CompanyRole, league?: Override, event?: Override) {
  const strip = (o?: Override) => {
    if (!o) return {};
    const { evidence, ...rest } = o;
    if (Object.keys(rest).length && !evidence?.trim()) throw new Error("Overrides require evidence");
    return Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined));
  };
  return { ...V0_ROLE_BASELINES[role], ...strip(league), ...strip(event) } as Params;
}

export interface Reaction { abnormal_return: number; abnormal_volume: number }
export interface Evaluation {
  outcome: "signal" | "no_signal";
  reason: string;
  confidence: string | null;
  components: Record<string, string>;
  params: Params;
  horizon_sessions: number | null;
}

/** history = prior market-adjusted reactions of this company to comparable events, available before the decision time. */
export function evaluateV0(params: Params, history: (Reaction | null)[], currentVolumeRatio: number | null): Evaluation {
  const known = history.filter((r): r is Reaction => r !== null && Number.isFinite(r.abnormal_return) && Number.isFinite(r.abnormal_volume));
  const base = { params, components: {} as Record<string, string>, confidence: null, horizon_sessions: null };
  if (known.length < params.min_history) return { ...base, outcome: "no_signal", reason: `insufficient history (${known.length}/${params.min_history})` };
  if (currentVolumeRatio === null || !Number.isFinite(currentVolumeRatio)) return { ...base, outcome: "no_signal", reason: "missing current volume" };
  const positive = known.filter((r) => r.abnormal_return > 0).length / known.length;
  const meanReturn = known.reduce((s, r) => s + r.abnormal_return, 0) / known.length;
  const volumeFactor = Math.min(1, Math.max(0, currentVolumeRatio / 2));
  const exposure = params.role_weight * params.stage_weight;
  const raw = positive * exposure * (0.5 + 0.5 * volumeFactor);
  const confidence = Math.min(1, Math.max(0, meanReturn > 0 ? raw : 0));
  const components = {
    historical_hit_rate: positive.toFixed(6), mean_abnormal_return: meanReturn.toFixed(6),
    volume_factor: volumeFactor.toFixed(6), exposure: exposure.toFixed(6), sample_size: String(known.length),
  };
  const ok = confidence >= params.min_confidence;
  return {
    params, components, confidence: confidence.toFixed(6),
    outcome: ok ? "signal" : "no_signal",
    reason: ok ? "meets confidence threshold" : "below confidence threshold",
    horizon_sessions: ok ? params.horizon_sessions : null,
  };
}
