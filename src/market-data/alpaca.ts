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
          throw new Error(`Alpaca request failed (${response.status}): ${body}`);
        }
        return await response.json() as T;
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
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

  async getIntradayBars(
    tickers: string[],
    timeframe: IntradayTimeframe,
    start: string,
    endExclusive: string,
    /** Historical recovery only: an unusable provider bar is skipped and reported instead of failing the whole request. */
    onInvalid?: (ticker: string) => void,
  ): Promise<IntradayBar[]> {
    if (tickers.length === 0) return [];
    if (tickers.length > 100) throw new Error("Alpaca symbol batches cannot exceed 100");
    if (Number.isNaN(Date.parse(start)) || Number.isNaN(Date.parse(endExclusive)) || Date.parse(endExclusive) <= Date.parse(start)) {
      throw new Error("Intraday bars require a valid increasing UTC interval");
    }
    const output = new Map<string, IntradayBar>();
    let pageToken: string | null = null;
    do {
      const params = new URLSearchParams({
        symbols: tickers.map(providerTicker).join(","), timeframe, start, end: endExclusive,
        limit: "10000", adjustment: "raw", feed: "iex", sort: "asc",
      });
      if (pageToken) params.set("page_token", pageToken);
      const page = await this.request<BarsPage>(this.dataBaseUrl, "/v2/stocks/bars", params);
      for (const [rawTicker, bars] of Object.entries(page.bars ?? {})) {
        const ticker = tickers.find((t) => providerTicker(t) === rawTicker.toUpperCase()) ?? rawTicker.toUpperCase();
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
  ): Promise<DailyBar[]> {
    if (tickers.length === 0) return [];
    if (tickers.length > 100) throw new Error("Alpaca symbol batches cannot exceed 100");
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
        feed: "iex",
        sort: "asc",
      });
      if (pageToken) params.set("page_token", pageToken);
      const page = await this.request<BarsPage>(this.dataBaseUrl, "/v2/stocks/bars", params);
      for (const [rawTicker, bars] of Object.entries(page.bars ?? {})) {
        const ticker = tickers.find((t) => providerTicker(t) === rawTicker.toUpperCase()) ?? rawTicker.toUpperCase();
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
