import { describe, expect, it, vi } from 'vitest';
import { LimitKeeper } from './limit-keeper.js';
import { SEC_PAUSE_MS, SEC_QUOTA, collectSec, companyIndex, filingsFrom } from './sec.js';
import type { Filing } from './sec.js';

const list = { 0: { cik_str: 1067983, ticker: 'BRK-B', title: 'Berkshire' }, 1: { cik_str: 1067983, ticker: 'BRK-A', title: 'Berkshire' }, 2: { cik_str: 320193, ticker: 'AAPL', title: 'Apple Inc.' } };
const forms = ['8-K', '10-Q', '10-K', '8-K/A', '10-Q/A', '10-K/A', '4', '144', 'S-8', '10-K405'];
const company = { name: 'Apple Inc.', filings: { recent: {
  form: forms, accessionNumber: forms.map((_, i) => `0000320193-26-00000${i}`), filingDate: forms.map(() => '2026-12-30'), reportDate: forms.map((_, i) => i ? '2026-12-29' : ''),
  acceptanceDateTime: forms.map((_, i) => i === 1 ? '' : '2026-12-30T23:30:14.000Z'), primaryDocument: forms.map(() => 'doc.htm'), items: forms.map(() => '2.02,9.01'),
} } };
const reply = (body: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers });
const collect = (call: unknown, save: (rows: Filing[]) => Promise<number> = async (r) => r.length, tickers = ['AAPL'], contact = 'owner@example.org') =>
  collectSec({ tickers, since: '2026-01-02', contact, call: call as typeof fetch, save });

describe('SEC filings', () => {
  it('keeps 8-K, 10-Q and 10-K with their amendments and nothing else', () => {
    expect(filingsFrom(company, { cik: '0000320193', tickers: ['AAPL'] }, '2026-01-02').map((f) => f.form)).toEqual(['8-K', '10-Q', '10-K', '8-K/A', '10-Q/A', '10-K/A']);
    expect(filingsFrom(company, { cik: '0000320193', tickers: ['AAPL'] }, '2026-12-31')).toEqual([]);
  });
  it('keeps filing, acceptance and report dates apart and never invents a missing one', () => {
    const [a, b] = filingsFrom(company, { cik: '0000320193', tickers: ['AAPL'] }, '2026-01-02');
    expect(a).toMatchObject({ filing_date: '2026-12-30', accepted_at: '2026-12-30T23:30:14.000Z', report_date: null, document_url: 'https://www.sec.gov/Archives/edgar/data/320193/000032019326000000/doc.htm' });
    expect(b).toMatchObject({ accepted_at: null, report_date: '2026-12-29' });
  });
  it('asks once per company for two share classes and never downloads a document', async () => {
    const urls: string[] = [];
    const result = await collect(async (url: string) => { urls.push(url); return reply(url.includes('company_tickers') ? list : company); }, undefined, ['BRK.B', 'BRK.A', 'AAPL', 'ZZZZ']);
    expect(urls).toEqual(['https://www.sec.gov/files/company_tickers.json', 'https://data.sec.gov/submissions/CIK0001067983.json', 'https://data.sec.gov/submissions/CIK0000320193.json']);
    expect(result).toMatchObject({ status: 'complete_response', companies: 2, notListed: ['ZZZZ'] });
    expect(companyIndex(list).get('BRK-B')!.tickers).toEqual(['BRK.B', 'BRK.A']);
  });
  it('starts at five requests a second', async () => {
    let now = Date.parse('2027-01-02T12:00:00Z'); const at: number[] = [];
    const keeper = new LimitKeeper({ quota: SEC_QUOTA, maxRequests: 9, minIntervalMs: SEC_PAUSE_MS, now: () => new Date(now), sleep: async (ms) => { now += ms; }, call: (async () => { at.push(now); return reply({}); }) as typeof fetch });
    for (let i = 0; i < 6; i++) await keeper.fetch('https://example.org');
    expect(at.at(-1)! - at[0]!).toBe(1000);
  });
  it('makes no request without a contact email', async () => {
    const call = vi.fn();
    expect((await collect(call, undefined, ['AAPL'], '')).status).toBe('http_error');
    expect(call).not.toHaveBeenCalled();
  });
  it('stops at a refusal but still saves what it already found', async () => {
    const save = vi.fn(async (r: Filing[]) => r.length); let n = 0;
    const result = await collect(async () => [reply(list), reply(company), reply({}, 403)][n++]!, save, ['AAPL', 'BRK.B', 'BRK.A']);
    expect(result).toMatchObject({ status: 'http_error', failure_reason: 'SEC HTTP 403', saved: 6 });
  });
  it('reports one failed company as unfinished so its batch is retried', async () => {
    let n = 0;
    expect((await collect(async () => [reply(list), reply({}, 500), reply(company)][n++]!, undefined, ['AAPL', 'BRK.B'])).status).toBe('partial');
  });
});
