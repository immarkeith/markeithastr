/** Two UTC triggers cover Saturday 7 PM Eastern; only the season's matching trigger runs. */
export function scheduledBackupDue(now: Date, schedule: string): boolean {
  const zone = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", timeZoneName: "shortOffset" })
    .formatToParts(now).find((p) => p.type === "timeZoneName")?.value;
  return zone === "GMT-5" ? schedule === "0 0 * * 0" : zone === "GMT-4" && schedule === "0 23 * * 6";
}
/** Recovery avoids daily-database writes during weekday sync and Saturday's evening backup. */
export function dailyCollectorsBusy(now: Date): boolean {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", hour: "2-digit", hourCycle: "h23" }).formatToParts(now).map((p) => [p.type, p.value]));
  const hour = Number(parts["hour"]), day = parts["weekday"];
  return day === "Sat" ? hour >= 19 && hour < 22 : day !== "Sun" && hour >= 16 && hour < 19;
}
