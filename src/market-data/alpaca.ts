import { providerTicker } from "./bar-csv.js";
import { assertDateString } from "./calendar.js";
import type { DailyBar, IntradayBar, IntradayTimeframe, MarketSession } from "./types.js";

interface AlpacaBar {
  t: string;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

interface BarsPage {
  bars: Record<string, AlpacaBar[] | null> | null;
  next_page_token: string | null;
}

/** "iex" is the single exchange ASTR collects live; "sip" is the consolidated tape, free for anything older than fifteen minutes. */
export type PriceFeed = "iex" | "sip";
/** One request may name many symbols; the provider pages by bars, not by symbols. Verified live with 2,000 symbols (December 2026). */
export const MAX_SYMBOLS = 2000;
export interface AlpacaAsset { id: string; symbol: string; name: string; exchange: string; status: string; tradable: boolean }
export interface CorporateAction { type: string; record: Record<string, unknown> }

export interface AlpacaOptions {
  keyId: string;
  secretKey: string;
  tradingBaseUrl?: string;
  dataBaseUrl?: string;
  fetchImpl?: typeof fetch;
  maxAttempts?: number;
}

function barDateInNewYork(timestamp: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(timestamp));
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values["year"]}-${values["month"]}-${values["day"]}`;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export class AlpacaMarketDataClient {
  private readonly keyId: string;
  private readonly secretKey: string;
  private readonly tradingBaseUrl: string;
  private readonly dataBaseUrl: string;
  private readonly fetchImpl: typeof fetch;
  private readonly maxAttempts: number;

  constructor(options: AlpacaOptions) {
    if (!options.keyId || !options.secretKey) throw new Error("Alpaca credentials are required");
    this.keyId = options.keyId;
    this.secretKey = options.secretKey;
    this.tradingBaseUrl = options.tradingBaseUrl ?? "https://api.alpaca.markets";
    this.dataBaseUrl = options.dataBaseUrl ?? "https://data.alpaca.markets";
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.maxAttempts = options.maxAttempts ?? 5;
  }

  private async request<T>(baseUrl: string, path: string, params: URLSearchParams): Promise<T> {
    let lastError: Error | undefined;
    for (let attempt = 1; attempt <= this.maxAttempts; attempt += 1) {
      try {
        const response = await this.fetchImpl(`${baseUrl}${path}?${params.toString()}`, {
          headers: {
            "APCA-API-KEY-ID": this.keyId,
            "APCA-API-SECRET-KEY": this.secretKey,
            Accept: "application/json",
          },
        });
        if (response.status === 429 || response.status >= 500) {
          const retryAfter = Number(response.headers.get("retry-after"));
          const delayMs = Number.isFinite(retryAfter) && retryAfter > 0
            ? retryAfter * 1000
            : Math.min(2 ** attempt * 250, 5_000);
          if (attempt < this.maxAttempts) {
            await new Promise((resolve) => setTimeout(resolve, delayMs));
            continue;
          }
        }
        if (!response.ok) {
          const body = (await response.text()).slice(0, 500);
          const failure = new Error(`Alpaca request failed (${response.status}): ${body}`);
          // A refused request (bad symbol, no permission) gives the same answer every time, so it is not repeated.
          if (response.status < 500 && response.status !== 429) throw Object.assign(failure, { final: true });
          throw failure;
        }
        return await response.json() as T;
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        if ((lastError as { final?: boolean }).final) throw lastError;
        if (attempt < this.maxAttempts) {
          await new Promise((resolve) => setTimeout(resolve, Math.min(2 ** attempt * 250, 5_000)));
        }
      }
    }
    throw lastError ?? new Error("Alpaca request failed");
  }

  async getCalendar(start: string, end: string): Promise<MarketSession[]> {
    assertDateString(start, "calendar start");
    assertDateString(end, "calendar end");
    const response = await this.request<MarketSession[]>(this.tradingBaseUrl, "/v2/calendar", new URLSearchParams({ start, end }));
    return response.map(({ date, open, close }) => ({ date, open, close }));
  }

  /** Every US stock, fund and other equity Alpaca lists with this status. Read-only reference data; no order endpoint is touched. */
  async getAssets(status: "active" | "inactive"): Promise<AlpacaAsset[]> {
    const rows = await this.request<Array<Record<string, unknown>>>(this.tradingBaseUrl, "/v2/assets", new URLSearchParams({ status, asset_class: "us_equity" }));
    return rows.filter((r) => typeof r["symbol"] === "string" && r["symbol"]).map((r) => ({ id: String(r["id"] ?? ""), symbol: String(r["symbol"]), name: String(r["name"] ?? ""),
      exchange: String(r["exchange"] ?? ""), status: String(r["status"] ?? status), tradable: r["tradable"] === true }));
  }

  /** Splits, dividends, mergers, spin-offs and symbol changes for every stock between two dates, exactly as the provider records them. */
  async getCorporateActions(start: string, end: string): Promise<CorporateAction[]> {
    assertDateString(start, "corporate action start"); assertDateString(end, "corporate action end");
    const output: CorporateAction[] = [];
    let pageToken: string | null = null;
    do {
      const params = new URLSearchParams({ start, end, limit: "1000", sort: "asc" });
      if (pageToken) params.set("page_token", pageToken);
      const page = await this.request<{ corporate_actions?: Record<string, Array<Record<string, unknown>> | null> | null; next_page_token?: string | null }>(this.dataBaseUrl, "/v1/corporate-actions", params);
      for (const [type, records] of Object.entries(page.corporate_actions ?? {})) for (const record of records ?? []) output.push({ type, record });
      pageToken = page.next_page_token ?? null;
    } while (pageToken);
    return output;
  }

  async getIntradayBars(
    tickers: string[],
    timeframe: IntradayTimeframe,
    start: string,
    endExclusive: string,
    /** Historical recovery only: an unusable provider bar is skipped and reported instead of failing the whole request. */
    onInvalid?: (ticker: string) => void,
    feed: PriceFeed = "iex",
  ): Promise<IntradayBar[]> {
    if (tickers.length === 0) return [];
    if (tickers.length > MAX_SYMBOLS) throw new Error(`Alpaca symbol batches cannot exceed ${MAX_SYMBOLS}`);
    const byProvider = new Map(tickers.map((t) => [providerTicker(t), t]));
    if (Number.isNaN(Date.parse(start)) || Number.isNaN(Date.parse(endExclusive)) || Date.parse(endExclusive) <= Date.parse(start)) {
      throw new Error("Intraday bars require a valid increasing UTC interval");
    }
    const output = new Map<string, IntradayBar>();
    let pageToken: string | null = null;
    do {
      const params = new URLSearchParams({
        symbols: tickers.map(providerTicker).join(","), timeframe, start, end: endExclusive,
        limit: "10000", adjustment: "raw", feed, sort: "asc",
      });
      if (pageToken) params.set("page_token", pageToken);
      const page = await this.request<BarsPage>(this.dataBaseUrl, "/v2/stocks/bars", params);
      for (const [rawTicker, bars] of Object.entries(page.bars ?? {})) {
        const ticker = byProvider.get(rawTicker.toUpperCase()) ?? rawTicker.toUpperCase();
        for (const bar of bars ?? []) {
          if (!bar.t || Number.isNaN(Date.parse(bar.t)) || ![bar.o, bar.h, bar.l, bar.c, bar.v].every(isFiniteNumber) || bar.o <= 0 || bar.h <= 0 || bar.l <= 0 || bar.c <= 0 || bar.v < 0) {
            if (onInvalid) { onInvalid(ticker); continue; }
            throw new Error(`Alpaca returned an invalid intraday bar for ${ticker}`);
          }
          const normalized: IntradayBar = { ticker, bar_time: new Date(bar.t).toISOString(), open: bar.o, high: bar.h, low: bar.l, close: bar.c, volume: Math.round(bar.v) };
          output.set(`${ticker}\u0000${normalized.bar_time}`, normalized);
        }
      }
      pageToken = page.next_page_token;
    } while (pageToken);
    return [...output.values()];
  }

  async getDailyBars(
    tickers: string[],
    start: string,
    endExclusive: string,
    /** Historical recovery only: an unusable provider bar is skipped and reported instead of failing the whole request. */
    onInvalid?: (ticker: string) => void,
    feed: PriceFeed = "iex",
  ): Promise<DailyBar[]> {
    if (tickers.length === 0) return [];
    if (tickers.length > MAX_SYMBOLS) throw new Error(`Alpaca symbol batches cannot exceed ${MAX_SYMBOLS}`);
    const byProvider = new Map(tickers.map((t) => [providerTicker(t), t]));
    assertDateString(start, "bar start");
    assertDateString(endExclusive, "exclusive bar end");

    const output = new Map<string, DailyBar>();
    let pageToken: string | null = null;
    do {
      const params = new URLSearchParams({
        symbols: tickers.map(providerTicker).join(","),
        timeframe: "1Day",
        start: `${start}T00:00:00Z`,
        end: `${endExclusive}T00:00:00Z`,
        limit: "10000",
        adjustment: "raw",
        feed,
        sort: "asc",
      });
      if (pageToken) params.set("page_token", pageToken);
      const page = await this.request<BarsPage>(this.dataBaseUrl, "/v2/stocks/bars", params);
      for (const [rawTicker, bars] of Object.entries(page.bars ?? {})) {
        const ticker = byProvider.get(rawTicker.toUpperCase()) ?? rawTicker.toUpperCase();
        for (const bar of bars ?? []) {
          if (
            !bar.t ||
            ![bar.o, bar.h, bar.l, bar.c, bar.v].every(isFiniteNumber) ||
            bar.o <= 0 || bar.h <= 0 || bar.l <= 0 || bar.c <= 0 || bar.v < 0
          ) {
            if (onInvalid) { onInvalid(ticker); continue; }
            throw new Error(`Alpaca returned an invalid daily bar for ${ticker}`);
          }
          const daily: DailyBar = {
            ticker,
            bar_date: barDateInNewYork(bar.t),
            open: bar.o,
            high: bar.h,
            low: bar.l,
            close: bar.c,
            volume: bar.v,
          };
          output.set(`${ticker}\u0000${daily.bar_date}`, daily);
        }
      }
      pageToken = page.next_page_token;
    } while (pageToken);

    return [...output.values()];
  }
}
