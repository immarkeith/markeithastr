import { describe, expect, test } from 'bun:test';
import { FORMULA_LANES, HOLDING_SESSIONS, FormulaSpecSchema, type FormulaSpec } from './formula-evolution.types';
import { splitResearchHistory, pastOnlyBars, assertTrainingObservation, defaultResearchBoundaries } from './formula-splitter';
import { generateFormulaCandidates, formulaProposalSignature, LANE_FACTOR_OWNERSHIP } from './formula-generators';

// Synthetic session identifiers test temporal mechanics, not historical performance or exchange coverage.
const sessions = Array.from({ length: 900 }, (_, i) => new Date(Date.UTC(2021, 5, 1 + i)).toISOString().slice(0, 10));
function at(i: number): string { const s = sessions[i]; if (!s) throw new Error('Fixture session missing'); return s; }
const splitInput = { sessions, research_start: at(20), validation_starts: [at(300), at(550)],
  holdout_start: at(750), holding_sessions: [1, 3, 5, 10, 20, 60, 180] as (typeof HOLDING_SESSIONS)[number][] };
function firstFold() { const f = splitResearchHistory(splitInput).folds[0]; if (!f) throw new Error('Fixture fold missing'); return f; }
function seed(lane: (typeof FORMULA_LANES)[number]): FormulaSpec {
  const factors = LANE_FACTOR_OWNERSHIP[lane];
  return FormulaSpecSchema.parse({ schema_version: 1, engine: 'astr-weighted-factors-v1',
    weights: Object.fromEntries(factors.map(key => [key, 100 / factors.length])),
    gates: { min_score_to_trade: 60, num_day_trades: 1, rsi_min: null, rsi_max: null,
      atr_pct_min: null, atr_pct_max: null, rel_volume_min: null },
    lookbacks: {}, bands: [], provenance: { source: 'synthetic-rule-fixture', revision: 'test', kind: 'original_seed' } });
}
function generator(lane: (typeof FORMULA_LANES)[number] = 'trend') {
  return { lane, baseline: seed(lane), holding_sessions: [...HOLDING_SESSIONS],
    limit: 10, offset: 0, excluded_signatures: [] as string[], revision: 'test' };
}

describe('Phase 2 protected session splitter', () => {
  test('approved June 2021 start and original horizons remain the default', () => {
    const input = defaultResearchBoundaries(sessions);
    expect(input.research_start).toBe('2021-06-01'); expect(input.holding_sessions).toEqual([...HOLDING_SESSIONS]);
    expect(input.holdout_start).toBe('2025-07-01');
  });
  test('180-session research purges 180 entries, not the illustrative 20', () => {
    const f = firstFold(); expect(f.max_holding_sessions).toBe(180);
    expect(f.purged_training_entries).toHaveLength(180);
    expect(f.training_entries.at(-1)).toBe(at(119));
    expect(f.training_outcomes_through).toBe(at(299));
  });
  test('max horizon determines the purge, not the order of holding options', () => {
    expect(splitResearchHistory({ ...splitInput, holding_sessions: [180, 1] }).folds[0]?.max_holding_sessions).toBe(180);
  });
  test('a training outcome on the final unprotected session is accepted', () => {
    expect(() => assertTrainingObservation(firstFold(), at(119), at(299))).not.toThrow();
  });
  test('a training label crossing into validation is rejected', () => {
    expect(() => assertTrainingObservation(firstFold(), at(119), at(300))).toThrow();
  });
  test('a nonexistent session cannot masquerade as an authentic training outcome', () => {
    const sparse = sessions.filter(s => s !== at(250));
    const f = splitResearchHistory({ ...splitInput, sessions: sparse }).folds[0];
    if (!f) throw new Error('Fixture fold missing');
    expect(() => assertTrainingObservation(f, at(100), at(250))).toThrow();
    expect(() => assertTrainingObservation(f, at(100), '2021-99-01')).toThrow();
  });
  test('purged entries cannot be reintroduced as training observations', () => {
    expect(() => assertTrainingObservation(firstFold(), at(120), at(299))).toThrow();
  });
  test('validation entry labels cannot cross the next protected window', () => {
    const f = firstFold(); expect(f.evaluation_entries.at(-1)).toBe(at(369));
    expect(f.immature_evaluation_entries).toHaveLength(180);
    expect(f.evaluation_sessions.at(-1)).toBe(at(549));
  });
  test('holdout stays separate from validation folds', () => {
    const split = splitResearchHistory(splitInput);
    expect(split.folds).toHaveLength(2); expect(split.holdout.kind).toBe('holdout');
    expect(split.holdout.evaluation_sessions[0]).toBe(at(750));
    expect(split.folds.every(f => f.evaluation_sessions.every(s => s < at(750)))).toBe(true);
  });
  test('unmatured long-horizon holdout remains empty rather than fabricated', () => {
    const holdout = splitResearchHistory(splitInput).holdout;
    expect(holdout.evaluation_entries).toHaveLength(0); expect(holdout.immature_evaluation_entries).toHaveLength(150);
  });
  test('warm-up dates are available for indicators but not training entries', () => {
    const split = splitResearchHistory(splitInput); expect(split.warmup_sessions).toHaveLength(20);
    expect(split.folds[0]?.training_entries[0]).toBe(at(20));
  });
  test('decision T sees only T-1 and earlier, not current open or close', () => {
    const bars = [{ date: at(298), close: 10 }, { date: at(299), close: 11 }, { date: at(300), close: 900 }];
    expect(pastOnlyBars(bars, at(300)).map(b => b.close)).toEqual([10, 11]);
  });
  test('future bar revisions cannot alter the historical feature slice', () => {
    const past = [{ date: at(299), close: 11 }];
    expect(pastOnlyBars([...past, { date: at(301), close: 9999 }], at(300))).toEqual(past);
  });
  test('duplicate and reversed sessions fail rather than inventing ordering', () => {
    expect(() => splitResearchHistory({ ...splitInput, sessions: [at(0), at(0)] })).toThrow();
    expect(() => splitResearchHistory({ ...splitInput, sessions: [...sessions].reverse() })).toThrow();
  });
  test('insufficient history fails closed even if a negative slice could return future dates', () => {
    expect(() => splitResearchHistory({ ...splitInput, validation_starts: [at(30), at(550)] })).toThrow();
  });
  test('reversed or duplicate fold boundaries fail', () => {
    expect(() => splitResearchHistory({ ...splitInput, validation_starts: [at(550), at(300)] })).toThrow();
    expect(() => splitResearchHistory({ ...splitInput, validation_starts: [at(300), at(300)] })).toThrow();
  });
  test('invalid calendar dates and unordered feature bars fail', () => {
    expect(() => pastOnlyBars([{ date: '2021-02-30' }], at(300))).toThrow();
    expect(() => pastOnlyBars([{ date: at(299) }, { date: at(298) }], at(300))).toThrow();
  });
  test('output session boundaries cannot be edited after splitting', () => {
    expect(Object.isFrozen(firstFold().training_entries)).toBe(true); expect(Object.isFrozen(firstFold())).toBe(true);
  });
});

describe('Phase 2 independent untested proposals', () => {
  test('all seven lanes create their own candidates without cross-lane factors', () => {
    for (const lane of FORMULA_LANES) {
      const batch = generateFormulaCandidates(generator(lane)); expect(batch.proposals.length).toBeGreaterThan(0);
      expect(batch.proposals.every(p => p.lane === lane && p.state === 'UNTESTED' &&
        Object.keys(p.formula_spec.weights).every(key => LANE_FACTOR_OWNERSHIP[lane].includes(key)))).toBe(true);
    }
  });
  test('all approved horizons including 60 and 180 are proposed', () => {
    expect(generateFormulaCandidates(generator()).proposals.slice(0, 7).map(p => p.target_holding_days)).toEqual([...HOLDING_SESSIONS]);
  });
  test('proposing candidates leaves the original V0 definition unchanged', () => {
    const p = generator(); const before = JSON.stringify(p.baseline); generateFormulaCandidates(p);
    expect(JSON.stringify(p.baseline)).toBe(before); expect(p.baseline.provenance.kind).toBe('original_seed');
  });
  test('bounded batches stop at ten, and bigger requests are rejected', () => {
    expect(generateFormulaCandidates(generator()).proposals).toHaveLength(10);
    expect(() => generateFormulaCandidates({ ...generator(), limit: 11 })).toThrow();
  });
  test('resumable batches do not repeat earlier proposals with the same manifest', () => {
    const p = generator(); const a = generateFormulaCandidates(p);
    const b = generateFormulaCandidates({ ...p, offset: a.next_offset });
    expect(b.proposals.some(row => a.proposals.some(other => other.signature === row.signature))).toBe(false);
    expect(b.next_offset).toBe(20);
  });
  test('archived signatures are excluded without deleting or mutating the archive', () => {
    const p = generator(); const a = generateFormulaCandidates(p);
    const excluded = a.proposals.map(row => row.signature);
    const b = generateFormulaCandidates({ ...p, excluded_signatures: excluded });
    expect(b.proposals.some(row => excluded.includes(row.signature))).toBe(false); expect(excluded).toHaveLength(10);
  });
  test('reordering weight keys or changing provenance does not duplicate semantic identity', () => {
    const s = seed('trend'); const reversed = { ...s, weights: Object.fromEntries(Object.entries(s.weights).reverse()),
      provenance: { ...s.provenance, revision: 'renamed' } };
    expect(formulaProposalSignature('trend', s, 3)).toBe(formulaProposalSignature('trend', reversed, 3));
    expect(formulaProposalSignature('trend', s, 3)).not.toBe(formulaProposalSignature('trend', s, 180));
  });
  test('weight transfers preserve 100 and never create negative weights', () => {
    const p = { ...generator(), holding_sessions: [3] as (typeof HOLDING_SESSIONS)[number][] };
    const batch = generateFormulaCandidates(p);
    for (const row of batch.proposals) {
      expect(Object.values(row.formula_spec.weights).reduce((a, b) => a + b, 0)).toBeCloseTo(100);
      expect(Object.values(row.formula_spec.weights).every(v => v >= 0)).toBe(true);
    }
    expect(batch.proposals.some(row => JSON.stringify(row.formula_spec.weights) !== JSON.stringify(p.baseline.weights))).toBe(true);
  });
  test('another lane factor cannot be smuggled into the Trend baseline', () => {
    expect(() => generateFormulaCandidates({ ...generator(), baseline: { ...seed('trend'), weights: { downside_protection: 100 } } })).toThrow();
  });
  test('candidates cannot masquerade as benchmarks during generation', () => {
    const baseline = seed('trend'); baseline.provenance.kind = 'candidate';
    expect(() => generateFormulaCandidates({ ...generator(), baseline })).toThrow();
  });
  test('generator refuses validation results or undeclared optimization fields', () => {
    expect(() => generateFormulaCandidates({ ...generator(), validation_metrics: { sharpe: 99 } } as ReturnType<typeof generator>)).toThrow();
  });
  test('real optional gate experiments do not become neutral seed controls', () => {
    const p = { ...generator('contrarian'), holding_sessions: [3] as (typeof HOLDING_SESSIONS)[number][], offset: 20 };
    const batch = generateFormulaCandidates(p);
    expect(batch.proposals.some(row => row.formula_spec.gates.rsi_max === 40)).toBe(true);
    expect(seed('contrarian').gates.rsi_max).toBeNull();
  });
  test('duplicate horizon choices are rejected rather than double counting experiments', () => {
    expect(() => generateFormulaCandidates({ ...generator(), holding_sessions: [3, 3] })).toThrow();
  });
});