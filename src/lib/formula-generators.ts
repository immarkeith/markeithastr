import { z } from 'zod';
import { FormulaLaneSchema, FormulaSpecSchema, HoldingSessionsSchema,
  type FormulaLane, type FormulaSpec } from './formula-evolution.types';

/** Ownership follows the real lane seeds, not another researcher's winning formula. */
export const LANE_FACTOR_OWNERSHIP: Record<FormulaLane, readonly string[]> = {
  lead: ['trend', 'momentum', 'volume', 'relative_strength', 'volatility_quality'],
  trend: ['trend', 'momentum', 'relative_strength', 'volume'],
  contrarian: ['pullback', 'oversold_reversal', 'down_streak', 'volume_dryup', 'trend'],
  consistency: ['return_stability', 'positive_days', 'low_drawdown', 'atr_stability', 'trend'],
  growth: ['growth_acceleration', 'long_relative_strength', 'sustained_advance', 'momentum'],
  risk: ['reward_per_risk', 'downside_protection', 'worst_day', 'liquidity_depth', 'volatility_quality'],
  skeptic: ['trend', 'momentum', 'volatility_quality', 'low_drawdown', 'worst_day'],
};
type Gates = FormulaSpec['gates'];
const GATE_EXPERIMENTS: Record<FormulaLane, readonly Partial<Gates>[]> = {
  lead: [],
  trend: [{ rsi_max: 80 }, { rel_volume_min: 1.2 }, { atr_pct_min: 1.5 }],
  contrarian: [{ rsi_max: 55 }, { rsi_max: 40 }, { atr_pct_max: 6 }],
  consistency: [{ atr_pct_max: 4 }, { atr_pct_min: 1 }, { rsi_max: 72 }],
  growth: [{ rel_volume_min: 1.1 }, { rsi_max: 78 }, { rsi_min: 45 }],
  risk: [{ atr_pct_max: 5 }, { atr_pct_max: 3.5 }, { rsi_max: 75 }],
  skeptic: [{ atr_pct_max: 4 }, { rsi_min: 60 }, { rel_volume_min: null }],
};
const GeneratorInputSchema = z.object({
  lane: FormulaLaneSchema, baseline: FormulaSpecSchema,
  holding_sessions: z.array(HoldingSessionsSchema).min(1),
  limit: z.number().int().min(1).max(10), offset: z.number().int().nonnegative(),
  excluded_signatures: z.array(z.string()), revision: z.string().min(1),
}).strict();
export type GeneratorInput = z.infer<typeof GeneratorInputSchema>;
export interface FormulaProposal {
  lane: FormulaLane;
  hypothesis_name: string;
  formula_spec: FormulaSpec;
  target_holding_days: number;
  signature: string;
  state: 'UNTESTED';
}
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value !== null && typeof value === 'object') return `{${Object.entries(value)
    .sort(([a], [b]) => a.localeCompare(b)).map(([key, v]) => `${JSON.stringify(key)}:${canonical(v)}`).join(',')}}`;
  return JSON.stringify(value) ?? 'null';
}
/** Semantic identity excludes name/provenance so a retry or rename cannot duplicate an experiment. */
export function formulaProposalSignature(lane: FormulaLane, spec: FormulaSpec, holding: number): string {
  FormulaLaneSchema.parse(lane); FormulaSpecSchema.parse(spec); HoldingSessionsSchema.parse(holding);
  const { provenance: _provenance, ...definition } = spec;
  return canonical({ lane, definition, holding });
}

/** Proposals, not winners. No metrics, other-lane formulas, validation data or AI claims are accepted. */
export function generateFormulaCandidates(input: GeneratorInput) {
  const p = GeneratorInputSchema.parse(input);
  if (p.baseline.provenance.kind !== 'original_seed') throw new Error('Verified lane V0 seed required');
  if (new Set(p.holding_sessions).size !== p.holding_sessions.length) throw new Error('Duplicate holding durations');
  const own = LANE_FACTOR_OWNERSHIP[p.lane];
  if (Object.keys(p.baseline.weights).some(key => !own.includes(key))) throw new Error('Cross-lane factor rejected');
  const provenance = { source: `independent-${p.lane}-proposal-v1`, revision: p.revision, kind: 'candidate' as const };
  const variants: { label: string; spec: FormulaSpec }[] = [{ label: 'seed-holding-control', spec: { ...p.baseline, provenance } }];
  const factors = Object.keys(p.baseline.weights).sort();
  for (const recipient of factors) {
    for (const donor of factors) {
      if (donor === recipient || (p.baseline.weights[donor] ?? 0) < 5 || (p.baseline.weights[recipient] ?? 0) > 95) continue;
      variants.push({ label: `weight-${donor}-to-${recipient}`, spec: {
        ...p.baseline, provenance, weights: { ...p.baseline.weights,
          [recipient]: (p.baseline.weights[recipient] ?? 0) + 5,
          [donor]: (p.baseline.weights[donor] ?? 0) - 5 },
      } });
    }
  }
  for (const gates of GATE_EXPERIMENTS[p.lane]) {
    const spec = { ...p.baseline, provenance, gates: { ...p.baseline.gates, ...gates } };
    if (FormulaSpecSchema.safeParse(spec).success) variants.push({ label: `gate-${canonical(gates)}`, spec });
  }
  const seen = new Set(p.excluded_signatures);
  const proposals: FormulaProposal[] = [];
  for (const variant of variants) {
    for (const holding of p.holding_sessions) {
      const spec = FormulaSpecSchema.parse(variant.spec);
      const signature = formulaProposalSignature(p.lane, spec, holding);
      if (seen.has(signature)) continue;
      seen.add(signature);
      proposals.push({ lane: p.lane, hypothesis_name: `${p.lane}:${variant.label}:hold-${holding}`,
        formula_spec: spec, target_holding_days: holding, signature, state: 'UNTESTED' });
    }
  }
  const batch = proposals.slice(p.offset, p.offset + p.limit);
  return { proposals: batch, next_offset: p.offset + batch.length,
    exhausted: p.offset + batch.length >= proposals.length, total_available: proposals.length };
}