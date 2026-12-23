// Owner-controlled Vercel read-only endpoint. No credentials or private rows leave this handler.
import { createClient } from '@supabase/supabase-js';
import { AlpacaMarketDataClient } from '../../src/market-data/alpaca.js';
import { calendarForBanner, readCollectionStatus } from '../../src/market-data/collection-status.js';
import type { supabaseAdmin } from '../../src/integrations/supabase/client.server.js';

export async function GET(): Promise<Response> {
  const url = process.env['SUPABASE_URL'] || process.env['NEXT_PUBLIC_SUPABASE_URL'];
  const key = process.env['SUPABASE_PUBLISHABLE_KEY'] || process.env['NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'] || process.env['SUPABASE_ANON_KEY'] || process.env['NEXT_PUBLIC_SUPABASE_ANON_KEY'] || process.env['VITE_SUPABASE_PUBLISHABLE_KEY'] || process.env['VITE_SUPABASE_ANON_KEY'];
  if (!url || !key) return Response.json({ error: 'Collection status is not configured' }, { status: 503 });
  try {
    // Public SELECT policy covers only aggregate telemetry, never the private price tables.
    const db = createClient(url, key, { auth: { persistSession: false } });
    const snapshot = await readCollectionStatus(db as typeof supabaseAdmin);
    const keyId = process.env['ALPACA_LIVE_KEY_ID'], secretKey = process.env['ALPACA_LIVE_SECRET_KEY'];
    let sessions: unknown = snapshot.sessions;
    if (keyId && secretKey) {
      const client = new AlpacaMarketDataClient({ keyId, secretKey, tradingBaseUrl: process.env['ALPACA_LIVE_ENDPOINT'] ?? 'https://api.alpaca.markets' });
      try { sessions = await calendarForBanner(client); } catch { /* Keep verified stored calendar and live collection counts. */ }
    }
    return Response.json({ ...snapshot, sessions }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) { console.error('Collection status read failed', error instanceof Error ? error.message : 'unknown'); return Response.json({ error: 'Collection status temporarily unavailable' }, { status: 503 }); }
}
