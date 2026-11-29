import { z } from 'zod';
import { HOLDING_SESSIONS, HoldingSessionsSchema } from './formula-evolution.types';

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => {
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}, 'Invalid session date');
export const ResearchSplitInputSchema = z.object({
  sessions: z.array(date).min(2),
  research_start: date,
  validation_starts: z.array(date).min(2),
  holdout_start: date,
  holding_sessions: z.array(HoldingSessionsSchema).min(1),
}).strict();
export type ResearchSplitInput = z.infer<typeof ResearchSplitInputSchema>;
export interface ResearchFold {
  id: string;
  kind: 'validation' | 'holdout';
  /** Dates eligible for decisions, not the indicator warm-up data. */
  training_entries: readonly string[];
  training_outcomes_through: string;
  evaluation_entries: readonly string[];
  evaluation_sessions: readonly string[];
  purged_training_entries: readonly string[];
  immature_evaluation_entries: readonly string[];
  max_holding_sessions: number;
}
export interface ResearchSplit {
  folds: readonly ResearchFold[];
  holdout: ResearchFold;
  warmup_sessions: readonly string[];
  holding_sessions: readonly number[];
}

/** Inputs are verified exchange sessions: never synthesize weekdays or a coverage percentage. */
export function splitResearchHistory(input: ResearchSplitInput): ResearchSplit {
  const p = ResearchSplitInputSchema.parse(input);
  if (p.sessions.some((s, i) => i > 0 && (p.sessions[i - 1] ?? '') >= s)) {
    throw new Error('Sessions must be unique and strictly increasing');
  }
  if (new Set(p.holding_sessions).size !== p.holding_sessions.length) throw new Error('Duplicate holding durations');
  if (p.validation_starts.some((s, i) => s <= p.research_start ||
    (i > 0 && (p.validation_starts[i - 1] ?? '') >= s)) ||
    (p.validation_starts.at(-1) ?? '') >= p.holdout_start) throw new Error('Invalid chronological boundaries');
  const startIndex = p.sessions.findIndex(s => s >= p.research_start);
  const maxHolding = Math.max(...p.holding_sessions);
  const boundaries = [...p.validation_starts, p.holdout_start];
  const parts = boundaries.map((boundary, i): ResearchFold => {
    const validationIndex = p.sessions.findIndex(s => s >= boundary);
    const next = boundaries[i + 1];
    const endIndex = next === undefined ? p.sessions.length : p.sessions.findIndex(s => s >= next);
    if (startIndex < 0 || validationIndex <= startIndex || endIndex <= validationIndex) {
      throw new Error('Insufficient authentic sessions for split');
    }
    const trainEnd = validationIndex - maxHolding;
    if (trainEnd <= startIndex) throw new Error('Insufficient training after purge');
    const trainingEntries = p.sessions.slice(startIndex, trainEnd);
    const trainingOutcomesThrough = p.sessions[validationIndex - 1];
    const evaluationEnd = Math.max(validationIndex, endIndex - maxHolding);
    if (trainingEntries.length === 0 || !trainingOutcomesThrough) throw new Error('Insufficient training after purge');
    return Object.freeze({
      id: i === boundaries.length - 1 ? 'holdout' : `fold-${i + 1}`,
      kind: i === boundaries.length - 1 ? 'holdout' : 'validation',
      training_entries: Object.freeze(trainingEntries), training_outcomes_through: trainingOutcomesThrough,
      evaluation_entries: Object.freeze(p.sessions.slice(validationIndex, evaluationEnd)),
      evaluation_sessions: Object.freeze(p.sessions.slice(validationIndex, endIndex)),
      purged_training_entries: Object.freeze(p.sessions.slice(trainEnd, validationIndex)),
      immature_evaluation_entries: Object.freeze(p.sessions.slice(evaluationEnd, endIndex)),
      max_holding_sessions: maxHolding,
    });
  });
  const holdout = parts.at(-1);
  if (!holdout) throw new Error('Holdout missing');
  return Object.freeze({ folds: Object.freeze(parts.slice(0, -1)), holdout,
    warmup_sessions: Object.freeze(p.sessions.slice(0, startIndex)),
    holding_sessions: Object.freeze([...p.holding_sessions]) });
}

/** Both scoring and labels must be restricted; an outcome crossing the cutoff is forbidden. */
export function assertTrainingObservation(fold: ResearchFold, entrySession: string, exitSession: string) {
  date.parse(entrySession); date.parse(exitSession);
  if (!fold.training_entries.includes(entrySession) || exitSession < entrySession ||
    exitSession > fold.training_outcomes_through ||
    (!fold.training_entries.includes(exitSession) && !fold.purged_training_entries.includes(exitSession))) {
    throw new Error('Training observation leaks protected data or lacks an authentic session');
  }
}

/** The last completed bar is T-1; the entry session open/close is never an indicator input. */
export function pastOnlyBars<T extends { date: string }>(bars: readonly T[], decisionSession: string): T[] {
  date.parse(decisionSession);
  for (let i = 0; i < bars.length; i++) {
    const bar = bars[i];
    if (!bar) throw new Error('Missing bar');
    date.parse(bar.date);
    if (i > 0 && (bars[i - 1]?.date ?? '') >= bar.date) throw new Error('Bars must be unique and chronological');
  }
  return bars.filter(b => b.date < decisionSession);
}

/** Calendar dates are requests; the splitter resolves them against authentic session dates. */
export function defaultResearchBoundaries(sessions: string[]): ResearchSplitInput {
  return { sessions, research_start: '2021-06-01',
    validation_starts: ['2023-01-01', '2023-07-01', '2024-01-01', '2024-07-01', '2025-01-01'],
    holdout_start: '2025-07-01', holding_sessions: [...HOLDING_SESSIONS] };
}