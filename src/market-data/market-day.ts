import { easternDateTimeToUtc } from "./calendar.js";
import { DETAIL_MS } from "./intraday.js";
import type { MarketSession } from "./types.js";

/**
 * One run follows the whole trading day by its own clock. GitHub starts scheduled runs hours late or not at all (December 28-30, 2026:
 * two pulls in market hours across three days), so a day must need one start, not twenty-six.
 */
/** Two minutes after each quarter hour: the live bar has settled, and SIP's sixteen-minute wait on the bar before it is over. */
export const PASS_OFFSET_MS = 2 * 60_000;
/** A start this long before the open waits for it; an earlier one does a single pass and leaves the day to a later start. */
export const EARLY_START_MS = 4 * 3_600_000;
/** 4:30 PM Eastern on a regular day: when the full-session reconciliation is due. */
export const RECONCILE_AFTER_CLOSE_MS = 30 * 60_000;

/** 9:47 AM through 4:17 PM Eastern on a regular day. The last pass exists for the closing bar, which SIP serves sixteen minutes later. */
export function dayPasses(session: MarketSession): number[] {
  const open = easternDateTimeToUtc(session.date, session.open).getTime(), close = easternDateTimeToUtc(session.date, session.close).getTime(), out: number[] = [];
  for (let t = open + DETAIL_MS; t <= close + DETAIL_MS; t += DETAIL_MS) out.push(t + PASS_OFFSET_MS);
  return out;
}
export type DayPlan = { follow: false; reason: string } | { follow: true; passes: number[]; reconcileAt: number };
/** What a run started now should do. A late start collects at once (each pass makes up everything missed), then keeps to the clock. */
export function planDay(session: MarketSession | undefined, now: Date): DayPlan {
  if (!session) return { follow: false, reason: "No trading session today" };
  const all = dayPasses(session), at = now.getTime(), open = easternDateTimeToUtc(session.date, session.open).getTime();
  if (at > all.at(-1)!) return { follow: false, reason: "The session is over" };
  if (at < open - EARLY_START_MS) return { follow: false, reason: "Too early to wait for the open" };
  const ahead = all.filter((t) => t > at), late = ahead.length < all.length;
  return { follow: true, passes: late ? [at, ...ahead] : ahead, reconcileAt: easternDateTimeToUtc(session.date, session.close).getTime() + RECONCILE_AFTER_CLOSE_MS };
}
/** Drops passes whose time went by while an earlier one was still working; the newest of them still runs, once. */
export const duePasses = (passes: readonly number[], now: number): number[] => {
  const past = passes.filter((t) => t <= now);
  return [...past.slice(-1), ...passes.filter((t) => t > now)];
};
