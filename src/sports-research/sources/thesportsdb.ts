import type { Snapshot } from "../storage";

/** TheSportsDB free tier: public schedule data only. Free responses are capped, so coverage is recorded, never assumed complete. */
export const FREE_TIER_EVENT_CAP = 15;

export interface RawSportsDbEvent { [key: string]: string | null | undefined }

export interface NormalizedEvent { record_key: string; payload: Snapshot }

export function normalizeEvent(raw: RawSportsDbEvent, firstSeenAt: string): NormalizedEvent | null {
  const id = raw["idEvent"], date = raw["dateEvent"];
  if (!id || !date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const ts = raw["strTimestamp"];
  return {
    record_key: `thesportsdb:event:${id}`,
    payload: {
      source: "thesportsdb", source_event_id: id,
      name: raw["strEvent"] ?? null, league_id: raw["idLeague"] ?? null, league: raw["strLeague"] ?? null,
      sport: raw["strSport"] ?? null, season: raw["strSeason"] ?? null, round: raw["intRound"] ?? null,
      home_team: raw["strHomeTeam"] ?? null, away_team: raw["strAwayTeam"] ?? null,
      home_score: raw["intHomeScore"] ?? null, away_score: raw["intAwayScore"] ?? null,
      // Scheduled events are announced before they occur; announced_at stays null until a source states it.
      occurred_at: ts ? `${ts}Z` : `${date}T00:00:00Z`, occurred_date: date,
      announced_at: null, source_published_at: null, first_seen_at: firstSeenAt,
      event_type: "game", stage: null,
    },
  };
}

export interface SeasonFetch { status: "resolved" | "empty" | "failed"; events: RawSportsDbEvent[]; possiblyTruncated: boolean; error?: string; url: string }

export async function fetchSeason(apiKey: string, leagueId: string, season: string, fetcher: typeof fetch = fetch): Promise<SeasonFetch> {
  const url = `https://www.thesportsdb.com/api/v1/json/${encodeURIComponent(apiKey)}/eventsseason.php?id=${encodeURIComponent(leagueId)}&s=${encodeURIComponent(season)}`;
  const safeUrl = url.replace(`/json/${encodeURIComponent(apiKey)}/`, "/json/<key>/");
  try {
    const res = await fetcher(url);
    if (!res.ok) return { status: "failed", events: [], possiblyTruncated: false, error: `HTTP ${res.status}`, url: safeUrl };
    const body = (await res.json()) as { events?: RawSportsDbEvent[] | null };
    const events = body.events ?? [];
    return { status: events.length ? "resolved" : "empty", events, possiblyTruncated: events.length >= FREE_TIER_EVENT_CAP, url: safeUrl };
  } catch (e) {
    return { status: "failed", events: [], possiblyTruncated: false, error: e instanceof Error ? e.message : "fetch failed", url: safeUrl };
  }
}
