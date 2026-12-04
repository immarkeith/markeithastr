import { describe, expect, it } from "vitest";
import { fetchSeason, normalizeEvent } from "./thesportsdb";

describe("TheSportsDB normalization", () => {
  it("keeps occurred and first-seen separate and leaves announcement unknown", () => {
    const e = normalizeEvent({ idEvent: "1", dateEvent: "2021-09-10", strTimestamp: "2021-09-10T00:20:00" }, "2026-12-04T00:00:00Z")!;
    expect(e.record_key).toBe("thesportsdb:event:1");
    expect(e.payload).toMatchObject({ occurred_at: "2021-09-10T00:20:00Z", first_seen_at: "2026-12-04T00:00:00Z", announced_at: null });
  });
  it("rejects rows without identity or date instead of inventing them", () => {
    expect(normalizeEvent({ idEvent: "1" }, "x")).toBeNull();
  });
  it("records failure explicitly and hides the key", async () => {
    const res = await fetchSeason("secret", "4391", "2021", (async () => new Response("", { status: 500 })) as typeof fetch);
    expect(res).toMatchObject({ status: "failed", error: "HTTP 500" });
    expect(res.url).not.toContain("secret");
  });
});
