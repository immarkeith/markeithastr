import { describe, expect, it, vi } from 'vitest';
import { LimitKeeper, QuotaHold } from './limit-keeper.js';
import { publishedQuota, quotaFromProbe } from './policy.js';

const observed = () => quotaFromProbe({ endpoint: 'alpaca_news', observed_at: '2026-12-31T12:00:00Z', http_status: 200, quota_headers: { 'x-ratelimit-limit': '200' } }, '2026-12-31T12:00:00Z');

describe('shared limit keeper', () => {
  it('holds an unknown limit before any request', () => {
    const quota = quotaFromProbe({ endpoint: 'finnhub', observed_at: '2027-01-01T00:00:00Z', http_status: 200 }, '2027-01-01T00:00:00Z');
    expect(() => new LimitKeeper({ quota, maxRequests: 1 })).toThrow(QuotaHold);
  });
  it('accepts a cited published limit without inventing an HTTP observation', () => {
    const quota = publishedQuota({ provider: 'finnhub', credential_slot: 'FINNHUB_API_KEY', request_limit: 60, effective_at: '2027-01-01T00:00:00Z', source: 'https://finnhub.io/docs/api', plan: 'free' });
    expect(quota.http_status).toBeNull();
    expect(() => new LimitKeeper({ quota, maxRequests: 1, now: () => new Date('2027-01-02T00:00:00Z') })).not.toThrow();
  });
  it('leaves the reserved shared capacity untouched', async () => {
    const keeper = new LimitKeeper({ quota: observed(), maxRequests: 3, reserve: 20 });
    keeper.observe(new Response('{}', { headers: { 'x-ratelimit-remaining': '20' } }));
    await expect(keeper.beforeRequest()).rejects.toThrow('reserved capacity');
  });
  it('enforces the worker request ceiling', async () => {
    const keeper = new LimitKeeper({ quota: observed(), maxRequests: 1 });
    await keeper.beforeRequest();
    await expect(keeper.beforeRequest()).rejects.toThrow('request ceiling');
  });
  it('honors Retry-After before another request', async () => {
    let now = new Date('2027-01-01T00:00:00Z');
    const sleeps: number[] = [];
    const keeper = new LimitKeeper({ quota: observed(), maxRequests: 2, now: () => now, sleep: async (ms) => { sleeps.push(ms); now = new Date(now.getTime() + ms); } });
    keeper.observe(new Response('', { status: 429, headers: { 'retry-after': '2' } }));
    await keeper.beforeRequest();
    expect(sleeps).toEqual([2000]);
  });
  it('wrapped requests record remaining capacity and stop at the reserve', async () => {
    const call = vi.fn(async () => new Response('{}', { headers: { 'x-ratelimit-remaining': '20' } }));
    const keeper = new LimitKeeper({ quota: observed(), maxRequests: 2, reserve: 20, call: call as unknown as typeof fetch });
    await keeper.fetch('https://example.org');
    await expect(keeper.fetch('https://example.org')).rejects.toThrow('reserved capacity');
    expect(call).toHaveBeenCalledTimes(1);
  });
});
