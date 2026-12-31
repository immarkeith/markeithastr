import { describe, expect, it } from "vitest";
import { dailyCollectorsBusy, scheduledBackupDue } from "./backup-window";
describe("Saturday 7 AM Eastern backup", () => {
  it("selects only the winter trigger, even if GitHub starts late", () => {
    expect(scheduledBackupDue(new Date("2027-01-02T15:15:00Z"), "0 12 * * 6")).toBe(true);
    expect(scheduledBackupDue(new Date("2027-01-02T11:15:00Z"), "0 11 * * 6")).toBe(false);
  });
  it("selects only the summer trigger", () => {
    expect(scheduledBackupDue(new Date("2027-07-17T11:00:00Z"), "0 11 * * 6")).toBe(true);
    expect(scheduledBackupDue(new Date("2027-07-17T12:00:00Z"), "0 12 * * 6")).toBe(false);
  });
  it.each(["2027-01-02T11:59:00Z", "2027-01-02T15:00:00Z", "2027-01-03T00:00:00Z", "2027-07-17T10:59:00Z", "2027-07-17T14:00:00Z", "2027-07-17T23:00:00Z"])("allows recovery outside the morning window at %s", (time) => {
    expect(dailyCollectorsBusy(new Date(time))).toBe(false);
  });
  it.each(["2027-01-02T12:00:00Z", "2027-01-02T14:59:00Z", "2027-07-17T11:00:00Z", "2027-07-17T13:59:00Z"])("protects the morning backup at %s", (time) => {
    expect(dailyCollectorsBusy(new Date(time))).toBe(true);
  });
  it("protects Sunday's catch-up", () => {
    expect(dailyCollectorsBusy(new Date("2027-01-03T14:00:00Z"))).toBe(true); expect(dailyCollectorsBusy(new Date("2027-07-18T14:00:00Z"))).toBe(true);
    expect(dailyCollectorsBusy(new Date("2027-01-03T17:00:00Z"))).toBe(false);
  });
  it("keeps weekday sync unchanged", () => {
    expect(dailyCollectorsBusy(new Date("2026-12-28T21:00:00Z"))).toBe(true);
    expect(dailyCollectorsBusy(new Date("2026-12-29T00:00:00Z"))).toBe(false);
  });
});
