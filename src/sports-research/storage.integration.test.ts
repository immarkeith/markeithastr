import { describe, expect, it } from "vitest";
import { SportsResearchStore } from "./supabase-store";

const hasCredentials = Boolean(process.env["SUPABASE_URL"] && process.env["SUPABASE_SERVICE_ROLE_KEY"]);

describe("Sports storage against the configured database", () => {
  it.runIf(hasCredentials)("verifies private permissions, all 14 categories and all 13 deletion cases without persisting fixtures", async () => {
    const store = new SportsResearchStore();
    expect(await store.verify()).toMatchObject({
      verified: true, idempotency_categories: 14, deletion_cases: 13,
      pnl_immutable: true, shared_bars_protected: true, fixtures_rolled_back: true,
    });
  }, 30000);

  it.runIf(hasCredentials)("appends and reads back exact evidence, rejects changed retries, and deletes scores without changing rankings", async () => {
    const store = new SportsResearchStore();
    const key = `storage-integration-${crypto.randomUUID()}`;
    const score = { formula_key: "disposable-v0", score_decimal: "0.1234567890123456789", fixture: true };
    const ranking = { formula_key: "disposable-v0", score_decimal: "0.1234567890123456789", rank: 1, fixture: true };
    try {
      const first = await store.append("scores", key, score, 500000000);
      expect(first.payload).toEqual(score);
      expect((await store.append("scores", key, score, 500000000)).id).toBe(first.id);
      await expect(store.append("scores", key, { ...score, score_decimal: "0.1234567890123456788" }, 500000000)).rejects.toThrow("different evidence");
      const ranked = await store.append("rankings", key, ranking, 500000000);
      expect(await store.cleanup("scores", [key], "Disposable integration check")).toEqual({
        executed: false, category: "scores", matchingKeys: [key],
      });
      await expect(store.cleanup("scores", [key], "Disposable integration check", "rankings")).rejects.toThrow("Confirmation");
      expect(await store.cleanup("scores", [key], "Disposable integration check", "scores")).toMatchObject({ executed: true, deleted: 1 });
      expect(await store.cleanup("scores", [key], "Confirm score deletion")).toMatchObject({ matchingKeys: [] });
      const stillRanked = await store.append("rankings", key, ranking, 500000000);
      expect(stillRanked.id).toBe(ranked.id);
      expect(stillRanked.payload).toEqual(ranking);
    } finally {
      await store.cleanup("scores", [key], "Remove disposable verification scores", "scores");
      await store.cleanup("rankings", [key], "Remove disposable verification rankings", "rankings");
    }
  }, 30000);
});