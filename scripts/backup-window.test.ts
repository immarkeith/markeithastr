import { describe, expect, it } from "vitest";
import { dailyCollectorsBusy, scheduledBackupDue } from "./backup-window";
describe("Saturday 7 PM Eastern backup", () => {
  it("selects only the winter trigger, even if GitHub starts late", () => {
    expect(scheduledBackupDue(new Date("2026-12-27T00:15:00Z"), "0 0 * * 0")).toBe(true);
    expect(scheduledBackupDue(new Date("2026-12-26T23:15:00Z"), "0 23 * * 6")).toBe(false);
  });
  it("selects only the summer trigger", () => {
    expect(scheduledBackupDue(new Date("2027-07-17T23:00:00Z"), "0 23 * * 6")).toBe(true);
    expect(scheduledBackupDue(new Date("2027-07-18T00:00:00Z"), "0 0 * * 0")).toBe(false);
  });
  it.each(["2026-12-26T14:00:00Z", "2026-12-26T23:59:00Z", "2026-12-27T03:00:00Z", "2027-07-17T13:00:00Z", "2027-07-18T02:00:00Z"])("allows recovery outside the evening window at %s", (time) => {
    expect(dailyCollectorsBusy(new Date(time))).toBe(false);
  });
  it.each(["2026-12-27T00:00:00Z", "2026-12-27T02:59:00Z", "2027-07-17T23:00:00Z", "2027-07-18T01:59:00Z"])("protects the evening backup at %s", (time) => {
    expect(dailyCollectorsBusy(new Date(time))).toBe(true);
  });
  it("keeps weekday sync unchanged", () => {
    expect(dailyCollectorsBusy(new Date("2026-12-28T21:00:00Z"))).toBe(true);
    expect(dailyCollectorsBusy(new Date("2026-12-29T00:00:00Z"))).toBe(false);
  });
});
