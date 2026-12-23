import { describe, expect, it } from "vitest";
import { isAuthorizedCron } from "./cron-auth.js";

describe("isAuthorizedCron", () => {
  it("accepts the exact bearer secret", () => expect(isAuthorizedCron("Bearer s3cret", "s3cret")).toBe(true));
  it("rejects a wrong secret", () => expect(isAuthorizedCron("Bearer nope", "s3cret")).toBe(false));
  it("rejects a missing header", () => expect(isAuthorizedCron(null, "s3cret")).toBe(false));
  it("rejects everything when no secret is configured", () => expect(isAuthorizedCron("Bearer ", undefined)).toBe(false));
});
