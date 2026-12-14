import { eachBarCsv } from "../market-data/bar-csv";
import type { UnifiedHistory } from "../market-data/history";

export interface BarRow { ticker: string; bar_date: string; open: number; high: number; low: number; close: number; volume: number }
/** Dense per-ticker columns aligned to the market ticker's sessions; NaN marks an absent bar (never filled in). */
export interface Series { o: Float64Array; h: Float64Array; l: Float64Array; c: Float64Array; v: Float64Array }
export interface Market { sessions: string[]; tickers: string[]; series: Series[]; offSessionBars: number }

function emptySeries(n: number): Series {
  const col = () => new Float64Array(n).fill(NaN);
  return { o: col(), h: col(), l: col(), c: col(), v: col() };
}

class Builder {
  private readonly index: Map<string, number>;
  private readonly byTicker = new Map<string, Series>();
  offSessionBars = 0;
  constructor(private readonly sessions: string[]) { this.index = new Map(sessions.map((d, i) => [d, i])); }
  add(row: BarRow): void {
    const i = this.index.get(row.bar_date);
    if (i === undefined) { this.offSessionBars++; return; }
    let s = this.byTicker.get(row.ticker);
    if (!s) { s = emptySeries(this.sessions.length); this.byTicker.set(row.ticker, s); }
    if (!Number.isNaN(s.c[i]!)) {
      if (s.o[i] !== row.open || s.h[i] !== row.high || s.l[i] !== row.low || s.c[i] !== row.close || s.v[i] !== row.volume) throw new Error(`Conflicting historical prices: ${row.ticker} ${row.bar_date}`);
      return;
    }
    s.o[i] = row.open; s.h[i] = row.high; s.l[i] = row.low; s.c[i] = row.close; s.v[i] = row.volume;
  }
  finish(): Market {
    const tickers = [...this.byTicker.keys()].sort();
    return { sessions: this.sessions, tickers, series: tickers.map((t) => this.byTicker.get(t)!), offSessionBars: this.offSessionBars };
  }
}

/** Sessions are the market ticker's own bar dates, so no weekday or holiday is inferred. */
export function buildMarket(rows: BarRow[], marketTicker: string, endDate: string): Market {
  const sessions = [...new Set(rows.filter((r) => r.ticker === marketTicker && r.bar_date <= endDate).map((r) => r.bar_date))].sort();
  if (!sessions.length) throw new Error("Market benchmark bars missing");
  const builder = new Builder(sessions);
  for (const row of rows) if (row.bar_date <= endDate) builder.add(row);
  return builder.finish();
}

/** Headerless CSV export of daily_bars: ticker,bar_date,open,high,low,close,volume. Read-only; two streaming passes. */
export async function loadMarketCsv(path: string, marketTicker: string, endDate: string): Promise<Market> {
  const dates = new Set<string>();
  await eachBarCsv(path, (row) => { if (row.ticker === marketTicker && row.bar_date <= endDate) dates.add(row.bar_date); });
  if (!dates.size) throw new Error("Market benchmark bars missing");
  const builder = new Builder([...dates].sort());
  await eachBarCsv(path, (row) => { if (row.bar_date <= endDate) builder.add(row); });
  return builder.finish();
}

/** Every researcher receives the same verified archive + database view. No rows are restored to storage. */
export async function loadHistoryMarket(history: UnifiedHistory, marketTicker: string, endDate: string): Promise<Market> {
  const dates = new Set<string>();
  await history.eachBar(endDate, (row) => { dates.add(row.bar_date); }, [marketTicker]);
  if (!dates.size) throw new Error("Market benchmark bars missing");
  const builder = new Builder([...dates].sort());
  await history.eachBar(endDate, (row) => builder.add(row));
  return builder.finish();
}
