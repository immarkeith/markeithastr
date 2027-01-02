import { QuotaHold, fetchThrottled } from './limit-keeper.js';
import { publishedQuota } from './policy.js';
import type { NewsResult } from './collect.js';

/** SEC fair access: at most 10 requests a second, with a declared contact. The owner starts at half of that. */
export const SEC_QUOTA = publishedQuota({ provider: 'sec_edgar', credential_slot: 'SEC_EDGAR', request_limit: 10, window_seconds: 1, effective_at: '2027-01-02T00:00:00Z', source: 'https://www.sec.gov/about/developer-resources' });
export const SEC_PAUSE_MS = 200;
export const SEC_FORMS: ReadonlySet<string> = new Set(['8-K', '10-Q', '10-K', '8-K/A', '10-Q/A', '10-K/A']);
/** The same company reply always carries at least a year of filings, so a full annual cycle costs no extra request. */
export const SEC_LOOKBACK_DAYS = 365;

/** Metadata and links only; a document is fetched later, and only when a department needs it. */
export type Filing = {
  accession_number: string; cik: string; tickers: string[]; company: string; form: string;
  filing_date: string; accepted_at: string | null; report_date: string | null; items: string;
  document_url: string | null; index_url: string;
};
export type SecCompany = { cik: string; tickers: string[] };
export type SecResult = NewsResult & { companies: number; notListed: string[] };

const text = (v: unknown, max: number): string => typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '';
const day = (v: unknown): string | null => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v)) ? v : null;
/** SEC writes share classes with a hyphen (BRK-B); ASTR and Alpaca use a dot. */
const secSymbol = (ticker: string): string => ticker.trim().toUpperCase().replace(/\./g, '-');
const astrSymbol = (ticker: string): string => ticker.replace(/-([A-Z])$/, '.$1');

/** SEC's own ticker list. Share classes of one company become one request. */
export function companyIndex(body: unknown): Map<string, SecCompany> {
  const companies = new Map<string, SecCompany>(), bySymbol = new Map<string, SecCompany>();
  if (!body || typeof body !== 'object') return bySymbol;
  for (const row of Object.values(body) as Record<string, unknown>[]) {
    const n = row?.['cik_str'], symbol = row?.['ticker'];
    if (typeof n !== 'number' || !Number.isSafeInteger(n) || n <= 0 || typeof symbol !== 'string' || !symbol) continue;
    const cik = String(n).padStart(10, '0'), company = companies.get(cik) ?? { cik, tickers: [] };
    company.tickers.push(astrSymbol(symbol.toUpperCase()));
    companies.set(cik, company);
    bySymbol.set(symbol.toUpperCase(), company);
  }
  return bySymbol;
}

/** Keeps the approved forms. Filing, SEC acceptance and report dates stay separate; a missing one stays unknown. */
export function filingsFrom(body: unknown, company: SecCompany, since: string): Filing[] {
  const root = body as { name?: unknown; filings?: { recent?: Record<string, unknown[]> } } | null;
  const recent = root?.filings?.recent, forms = recent?.['form'], accessions = recent?.['accessionNumber'];
  if (!recent || !Array.isArray(forms) || !Array.isArray(accessions) || forms.length !== accessions.length) throw new Error('Invalid SEC response');
  const at = (field: string, i: number): unknown => recent[field]?.[i];
  return forms.flatMap((form, i): Filing[] => {
    const accession = accessions[i], filed = day(at('filingDate', i));
    if (typeof form !== 'string' || !SEC_FORMS.has(form) || typeof accession !== 'string' || !/^\d{10}-\d{2}-\d{6}$/.test(accession) || !filed || filed < since) return [];
    const folder = `https://www.sec.gov/Archives/edgar/data/${Number(company.cik)}/${accession.replace(/-/g, '')}/`;
    const document = text(at('primaryDocument', i), 200), accepted = at('acceptanceDateTime', i);
    return [{
      accession_number: accession, cik: company.cik, tickers: [...company.tickers].sort(), company: text(root?.name, 200) || company.cik, form, filing_date: filed,
      accepted_at: typeof accepted === 'string' && Number.isFinite(Date.parse(accepted)) ? new Date(accepted).toISOString() : null,
      report_date: day(at('reportDate', i)), items: text(at('items', i), 200),
      document_url: document ? folder + document.split('/').map(encodeURIComponent).join('/') : null, index_url: `${folder}${accession}-index.htm`,
    }];
  });
}

/** One ticker list request, then one request per company. Stops at a refusal instead of pressing on. */
export async function collectSec(options: {
  tickers: readonly string[]; since: string; contact: string; call: typeof fetch; save: (rows: Filing[]) => Promise<number>;
}): Promise<SecResult> {
  const result: SecResult = { status: 'complete_response', requests: 0, received: 0, saved: 0, failure_reason: null, companies: 0, notListed: [] };
  const stop = (status: 'http_error' | 'partial', reason: string): void => { result.status = status; result.failure_reason = reason; };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(options.contact)) { stop('http_error', 'SEC contact email is not configured'); return result; }
  const init = { headers: { 'User-Agent': `ASTR personal research ${options.contact}`, Accept: 'application/json' } };
  const call: typeof fetch = (input, request) => { result.requests++; return options.call(input, request); };
  let index: Map<string, SecCompany>;
  try {
    const r = await fetchThrottled(call, 'https://www.sec.gov/files/company_tickers.json', init);
    if (!r.ok) { stop('http_error', `SEC ticker list HTTP ${r.status}`); return result; }
    index = companyIndex(await r.json());
    if (!index.size) throw new Error('empty');
  } catch (e) { stop('http_error', e instanceof QuotaHold ? e.message : 'SEC ticker list unavailable'); return result; }
  const companies = new Map<string, SecCompany>();
  for (const ticker of new Set(options.tickers)) {
    const company = index.get(secSymbol(ticker));
    if (company) companies.set(company.cik, company); else result.notListed.push(ticker);
  }
  const found: Filing[] = [];
  let failed = 0;
  for (const company of companies.values()) {
    try {
      const r = await fetchThrottled(call, `https://data.sec.gov/submissions/CIK${company.cik}.json`, init);
      if (r.status === 403 || r.status === 429) { stop('http_error', `SEC HTTP ${r.status}`); break; }
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      found.push(...filingsFrom(await r.json(), company, options.since));
      result.companies++;
    } catch (e) {
      if (e instanceof QuotaHold) { stop('partial', e.message); break; }
      if (++failed >= 5) break; // One unreachable company must not lose the rest; an outage is not hammered.
    }
  }
  if (failed && result.status === 'complete_response') stop('partial', `${failed} SEC request(s) failed`);
  if (options.tickers.length && !companies.size) stop('http_error', 'No requested stock is in the SEC ticker list');
  result.received = found.length;
  try { result.saved = await options.save(found); }
  catch { result.status = 'failed'; result.failure_reason = 'SEC evidence save failed'; }
  return result;
}
