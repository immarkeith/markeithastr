import type { AlpacaMarketDataClient } from './alpaca.js';
import { addUtcDays, easternDate } from './calendar.js';
import type { supabaseAdmin } from '../integrations/supabase/client.server.js';
import type { MarketSession } from './types.js';

export interface CollectionSummary {
  source: 'intraday' | 'daily'; completed_at: string; session_date: string;
  bars_pulled: number | null; bars_qualified: number | null;
  scanned_stocks: number | null; qualified_stocks: number | null;
}
export async function calendarForBanner(client: AlpacaMarketDataClient, now = new Date()): Promise<MarketSession[]> {
  const today = easternDate(now);
  return client.getCalendar(addUtcDays(today, -7), addUtcDays(today, 40));
}
/** Called only after collection and readback succeed. Ageing and dry runs never call it. */
export async function recordCollection(db: typeof supabaseAdmin, client: AlpacaMarketDataClient, summary: CollectionSummary): Promise<void> {
  const sessions = await calendarForBanner(client);
  const { error } = await db.from('collection_status').upsert({ ...summary, sessions: sessions.map(({date,open,close}) => ({date,open,close})) }, { onConflict: 'source' });
  if (error) throw new Error(`Data saved, but collection summary could not be recorded: ${error.message}`);
}
export async function readCollectionStatus(db: typeof supabaseAdmin) {
  const { data, error } = await db.from('collection_status').select('source,completed_at,session_date,bars_pulled,bars_qualified,scanned_stocks,qualified_stocks,sessions');
  if (error) throw new Error('Collection summary unavailable');
  const newest = [...data].sort((a,b) => b.completed_at.localeCompare(a.completed_at))[0];
  return { generatedAt: new Date().toISOString(), collections: data.map(({sessions: _sessions, ...row}) => row), sessions: newest?.sessions ?? [] };
}

/** Degraded scans keep their verified prices but cannot replace whole-market telemetry. */
export function canPublishIntradayStatus(input: {backfill: boolean; mode: string; barCount: number; sessionDate: string | null; universeWarning: string | null}): boolean {
  return !input.backfill && input.mode === 'completed_interval_collection' && input.barCount > 0 && Boolean(input.sessionDate) && input.universeWarning === null;
}
