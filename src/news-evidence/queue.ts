/** Shared, evidence-only collection queue. It never changes price retention, formulas or trading decisions. */
export const RESEARCH_QUEUE_VERSION = 'research-queue-v1';
/** Supplemental company calls per run; guaranteed department lists are additional and always covered. */
export const RANKED_COMPANIES_PER_RUN = 120;
export const DEPARTMENT_ORDER = ['day-2-day', 'sports', 'popular', 'byob', 'short-term-spike', 'long-term', 'consumer-entertainment'] as const;

export type QueueQualification = { ticker: string; department: string; version: string; score: number | null; signalDate: string };
export type QueueEntry = { key: string; ticker: string; score: number | null; signalDate: string };
export type QueueLane = { key: string; department: string; version: string; entries: QueueEntry[] };
export type ResearchQueue = { version: string; asOf: string; lanes: QueueLane[]; guaranteed: Record<string, string[]>; unscored: number };
export type LaneCheckpoint = { offset: number; lastKey: string | null };
export type QueueCheckpoint = { version: string; lanes: Record<string, LaneCheckpoint> };
export type QueueSelection = { tickers: string[]; ranked: QueueEntry[]; checkpoint: QueueCheckpoint; attempted: number };

const ticker = (value: string): string => {
  const normalized = value.trim().toUpperCase();
  if (!/^[A-Z][A-Z0-9.-]{0,9}$/.test(normalized)) throw new Error(`Invalid queue ticker ${value}`);
  return normalized;
};
const unique = (values: readonly string[]): string[] => [...new Set(values.map(ticker))];
const date = (value: string): string => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(`${value}T00:00:00Z`))) throw new Error(`Invalid queue date ${value}`);
  return value;
};
const departmentOrder = (value: string): number => {
  const index = DEPARTMENT_ORDER.indexOf(value as (typeof DEPARTMENT_ORDER)[number]);
  return index < 0 ? DEPARTMENT_ORDER.length : index;
};

/** Rank within each frozen version only. Different departments' scores are not made artificially comparable. */
export function buildResearchQueue(input: { asOf: string; qualifications: readonly QueueQualification[]; guaranteed: Record<string, readonly string[]> }): ResearchQueue {
  const lanes = new Map<string, { department: string; version: string; byTicker: Map<string, QueueQualification> }>();
  for (const row of input.qualifications) {
    const symbol = ticker(row.ticker), department = row.department.trim(), version = row.version.trim();
    if (!department || !version) throw new Error('A queue qualification needs its department and frozen version');
    if (row.score !== null && !Number.isFinite(row.score)) throw new Error(`Invalid qualification score for ${symbol}`);
    const signalDate = date(row.signalDate), key = `${department}::${version}`;
    const lane = lanes.get(key) ?? { department, version, byTicker: new Map<string, QueueQualification>() };
    const prior = lane.byTicker.get(symbol), next = { ...row, ticker: symbol, department, version, signalDate };
    // One stock appears once per version. A duplicate from the same version may use its higher full score.
    if (!prior || (next.score !== null && (prior.score === null || next.score > prior.score)) || (next.score === prior.score && next.signalDate > prior.signalDate)) lane.byTicker.set(symbol, next);
    lanes.set(key, lane);
  }
  const ranked: QueueLane[] = [...lanes.entries()].map(([key, lane]) => ({
    key, department: lane.department, version: lane.version,
    entries: [...lane.byTicker.values()].map((row) => ({ key: row.ticker, ticker: row.ticker, score: row.score, signalDate: row.signalDate }))
      .sort((a, b) => (b.score ?? -Infinity) - (a.score ?? -Infinity) || b.signalDate.localeCompare(a.signalDate) || a.ticker.localeCompare(b.ticker)),
  })).sort((a, b) => departmentOrder(a.department) - departmentOrder(b.department) || a.department.localeCompare(b.department) || a.version.localeCompare(b.version));
  const guaranteed = Object.fromEntries(Object.entries(input.guaranteed).map(([group, list]): [string, string[]] => [group, unique(list)]).sort((a, b) => a[0].localeCompare(b[0])));
  return { version: RESEARCH_QUEUE_VERSION, asOf: date(input.asOf), lanes: ranked, guaranteed, unscored: ranked.reduce((n, lane) => n + lane.entries.filter((entry) => entry.score === null).length, 0) };
}

/**
 * Select one bounded batch, rotating through version lanes and skipping stocks already covered by another lane.
 * A caller saves the returned checkpoint only after the whole batch succeeds; withholding it retries that batch.
 */
export function selectQueueTickers(queue: ResearchQueue, previous: QueueCheckpoint | null, options: { maxRanked?: number; guaranteed?: readonly string[] } = {}): QueueSelection {
  if (queue.version !== RESEARCH_QUEUE_VERSION) throw new Error('Unsupported research queue version');
  const maxRanked = options.maxRanked ?? RANKED_COMPANIES_PER_RUN;
  if (!Number.isSafeInteger(maxRanked) || maxRanked < 0) throw new Error('The ranked queue batch size must be a non-negative integer');
  const fixed = unique(options.guaranteed ?? Object.values(queue.guaranteed).flat());
  const tickers = [...fixed], seen = new Set(fixed), ranked: QueueEntry[] = [];
  const priorLanes = previous?.version === RESEARCH_QUEUE_VERSION ? previous.lanes : {};
  const cursors: Record<string, LaneCheckpoint> = Object.fromEntries(Object.entries(priorLanes).map(([key, value]) => [key, { ...value }]));
  const active = queue.lanes.filter((lane) => lane.entries.length > 0).map((lane) => {
    const prior = priorLanes[lane.key];
    if (prior && (!Number.isSafeInteger(prior.offset) || prior.offset < 0 || (prior.lastKey !== null && typeof prior.lastKey !== 'string'))) throw new Error(`Invalid checkpoint for ${lane.key}`);
    let next = 0;
    if (prior) {
      const found = prior.lastKey === null ? -1 : lane.entries.findIndex((entry) => entry.key === prior.lastKey);
      next = found >= 0 ? (found + 1) % lane.entries.length : Math.min(prior.offset, lane.entries.length) % lane.entries.length;
    }
    return { lane, next, tried: 0 };
  });
  let attempted = 0;
  while (ranked.length < maxRanked && active.some((a) => a.tried < a.lane.entries.length)) {
    for (const a of active) {
      if (a.tried >= a.lane.entries.length || ranked.length >= maxRanked) continue;
      const entry = a.lane.entries[a.next]!;
      a.next = (a.next + 1) % a.lane.entries.length;
      a.tried++;
      attempted++;
      cursors[a.lane.key] = { offset: a.next, lastKey: entry.key };
      if (seen.has(entry.ticker)) continue;
      seen.add(entry.ticker);
      tickers.push(entry.ticker);
      ranked.push(entry);
    }
  }
  return { tickers, ranked, checkpoint: { version: RESEARCH_QUEUE_VERSION, lanes: cursors }, attempted };
}
