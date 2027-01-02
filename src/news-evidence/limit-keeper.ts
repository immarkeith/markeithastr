import { quotaUsable } from './policy.js';
import type { Quota } from './policy.js';

/** A held request is a safety stop, never permission to spend more quota. */
export class QuotaHold extends Error {
  constructor(message: string) { super(message); this.name = 'QuotaHold'; }
}

export type LimitKeeperOptions = {
  quota: Quota;
  /** Total requests this worker may attempt, including failed requests. */
  maxRequests: number;
  /** Requests deliberately left for higher-priority work in the same bucket. */
  reserve?: number;
  /** Minimum spacing between requests; the caller can choose a slower published-plan pace. */
  minIntervalMs?: number;
  /** Longest wait a worker accepts; a provider asking for more stops the worker instead of occupying the job. */
  maxWaitMs?: number;
  now?: () => Date;
  sleep?: (ms: number) => Promise<void>;
  call?: typeof fetch;
};

/**
 * One protected request gate for every worker using the same credential/bucket.
 * It reads only the saved quota record and response headers; no code setting can raise the limit.
 */
export class LimitKeeper {
  private readonly quota: Quota;
  private readonly maxRequests: number;
  private readonly reserve: number;
  private minIntervalMs: number;
  private readonly maxWaitMs: number;
  private readonly now: () => Date;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly call: typeof fetch;
  private requests = 0;
  private remaining: number | null = null;
  private notBefore = 0;
  private lastRequest = 0;
  readonly fetch: typeof fetch;

  constructor(options: LimitKeeperOptions) {
    this.quota = options.quota;
    this.maxRequests = options.maxRequests;
    this.reserve = options.reserve ?? 0;
    this.minIntervalMs = options.minIntervalMs ?? 0;
    this.maxWaitMs = options.maxWaitMs ?? Infinity;
    this.now = options.now ?? (() => new Date());
    this.sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
    this.call = options.call ?? fetch;
    if (!Number.isSafeInteger(this.maxRequests) || this.maxRequests <= 0) throw new QuotaHold('A positive request ceiling is required');
    if (!Number.isFinite(this.reserve) || this.reserve < 0 || !Number.isFinite(this.minIntervalMs) || this.minIntervalMs < 0) throw new QuotaHold('Invalid limit-keeper pacing or reserve');
    if (!quotaUsable(this.quota, this.now(), this.quota.provider, this.quota.credential_slot, this.reserve)) throw new QuotaHold(`${this.quota.provider} limit is not verified for this credential`);
    this.fetch = async (input, init) => {
      await this.beforeRequest();
      // The clock starts after any pacing or Retry-After wait, so waiting is never mistaken for a dead connection.
      const response = await this.call(input, { ...init, signal: init?.signal ?? AbortSignal.timeout(25_000) });
      this.observe(response);
      return response;
    };
  }

  get requestCount(): number { return this.requests; }
  get intervalMs(): number { return this.minIntervalMs; }

  async beforeRequest(): Promise<void> {
    const now = this.now();
    if (!quotaUsable(this.quota, now, this.quota.provider, this.quota.credential_slot, this.reserve)) throw new QuotaHold(`${this.quota.provider} limit is no longer usable`);
    if (this.requests >= this.maxRequests) throw new QuotaHold(`${this.quota.provider} request ceiling reached`);
    if (this.remaining !== null && this.remaining <= this.reserve) throw new QuotaHold(`${this.quota.provider} reserved capacity reached`);
    const wait = Math.max(this.notBefore - now.getTime(), this.lastRequest ? this.lastRequest + this.minIntervalMs - now.getTime() : 0);
    if (wait > this.maxWaitMs) throw new QuotaHold(`${this.quota.provider} asked for a ${Math.ceil(wait / 1000)}-second wait`);
    if (wait > 0) await this.sleep(wait);
    this.lastRequest = this.now().getTime();
    this.requests++;
  }

  /** Record only provider-reported capacity and throttling; never infer a larger allowance. */
  observe(response: Response): void {
    const raw = response.headers.get('x-ratelimit-remaining');
    if (raw !== null && /^\d+$/.test(raw)) this.remaining = Number(raw);
    const retry = response.headers.get('retry-after');
    if (retry !== null) {
      const seconds = /^\d+(?:\.\d+)?$/.test(retry) ? Number(retry) : NaN;
      const at = Number.isFinite(seconds) ? this.now().getTime() + seconds * 1000 : Date.parse(retry);
      if (Number.isFinite(at)) this.notBefore = Math.max(this.notBefore, at);
    }
    // A refusal at this pace means the pace is too fast here: halve the speed for the rest of the worker, never raise it again.
    if (response.status === 429) this.minIntervalMs = Math.min(60_000, Math.max(1000, this.minIntervalMs * 2));
    // Without Retry-After, do not immediately hammer a refused provider again in this worker.
    if (response.status === 429 && retry === null) this.notBefore = Math.max(this.notBefore, this.now().getTime() + 60_000);
  }
}

/** One retry after a throttled reply; the keeper has already recorded the wait and slowed down. */
export async function fetchThrottled(call: typeof fetch, url: string, init: RequestInit = {}): Promise<Response> {
  const attempt = () => call(url, { ...init, redirect: 'error' });
  const first = await attempt();
  return first.status === 429 ? attempt() : first;
}
