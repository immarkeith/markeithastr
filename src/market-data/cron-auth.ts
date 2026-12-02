import { timingSafeEqual } from "node:crypto";

/** True only when the Authorization header is exactly `Bearer <secret>`. */
export function isAuthorizedCron(header: string | null | undefined, secret: string | undefined): boolean {
  if (!secret || !header) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(header);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
