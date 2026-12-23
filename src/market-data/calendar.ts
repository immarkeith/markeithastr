import { MARKET_TIME_ZONE, type MarketSession } from "./types.js";

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TIME_PATTERN = /^(\d{2}):(\d{2})$/;

export function assertDateString(value: string, label = "date"): void {
  if (!DATE_PATTERN.test(value) || Number.isNaN(Date.parse(`${value}T00:00:00Z`))) {
    throw new Error(`Invalid ${label}: ${value}`);
  }
}

export function addUtcDays(value: string, days: number): string {
  assertDateString(value);
  const date = new Date(`${value}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function easternParts(date: Date): Record<string, number> {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: MARKET_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);

  const result: Record<string, number> = {};
  for (const part of parts) {
    if (part.type !== "literal") result[part.type] = Number(part.value);
  }
  return result;
}

function easternOffsetMs(utcDate: Date): number {
  const parts = easternParts(utcDate);
  const representedAsUtc = Date.UTC(
    parts["year"] ?? 0,
    (parts["month"] ?? 1) - 1,
    parts["day"] ?? 1,
    parts["hour"] ?? 0,
    parts["minute"] ?? 0,
    parts["second"] ?? 0,
  );
  return representedAsUtc - utcDate.getTime();
}

export function easternDateTimeToUtc(date: string, time: string): Date {
  assertDateString(date);
  const match = TIME_PATTERN.exec(time);
  if (!match) throw new Error(`Invalid Eastern time: ${time}`);
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  const day = Number(date.slice(8, 10));
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  const intendedAsUtc = Date.UTC(year, month - 1, day, hour, minute, 0);
  const firstGuess = intendedAsUtc - easternOffsetMs(new Date(intendedAsUtc));
  const corrected = intendedAsUtc - easternOffsetMs(new Date(firstGuess));
  return new Date(corrected);
}

export function easternDate(now: Date): string {
  const parts = easternParts(now);
  const year = String(parts["year"]).padStart(4, "0");
  const month = String(parts["month"]).padStart(2, "0");
  const day = String(parts["day"]).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function completedSessions(
  sessions: MarketSession[],
  now: Date,
  settlementBufferMinutes = 15,
): MarketSession[] {
  return sessions
    .filter((session) => {
      const availableAt = new Date(
        easternDateTimeToUtc(session.date, session.close).getTime() +
          settlementBufferMinutes * 60_000,
      );
      return availableAt.getTime() <= now.getTime();
    })
    .sort((left, right) => left.date.localeCompare(right.date));
}

export function sessionDates(sessions: MarketSession[]): Set<string> {
  return new Set(sessions.map((session) => session.date));
}
