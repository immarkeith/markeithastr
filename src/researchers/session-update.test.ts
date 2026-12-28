import { expect, it } from "vitest";
import { emptySession, updateSession } from "./session-update";

const bar = (ticker: string, time: string, close: number, low = close) => ({ ticker, bar_time: `2026-12-28T${time}:00.000Z`, open: close, high: close, low, close, volume: 1 });
it("records a move or a touched stop the first time it is seen, and a later pull never rewrites it", () => {
  const positions = [{ version: "byob", department: "byob", ticker: "NVDA", buyDate: "2026-12-24", entry: 100, stop: 95 }], previousClose = new Map([["NVDA", 100], ["UP", 10]]);
  const first = updateSession(emptySession("2026-12-28"), { bars: [bar("NVDA", "14:30", 99), bar("UP", "14:30", 10.6)], previousClose, positions, universe: new Map([["byob", new Set(["NVDA"])]]), now: new Date("2026-12-28T15:02:00Z") });
  // +6% in one session passes Short-Term's 5% starting floor but not Popular's 7.5%.
  expect(first.record.moves.map((m) => m.department)).toContain("short-term-spike");
  expect(first.record.moves.map((m) => m.department)).not.toContain("popular");
  // BYOB's 5% floor was reached too, but UP is not one of its stocks.
  expect(first.record.moves.map((m) => m.department)).not.toContain("byob");
  expect(first.record.stopTouches).toEqual([]);
  const second = updateSession(first.record, { bars: [bar("NVDA", "14:30", 99), bar("NVDA", "14:45", 97, 94), bar("UP", "14:30", 10.6), bar("UP", "14:45", 9)], previousClose, positions, universe: new Map([["byob", new Set(["NVDA"])]]), now: new Date("2026-12-28T15:17:00Z") });
  expect(second.record.stopTouches).toEqual([{ version: "byob", ticker: "NVDA", stop: 95, at: "2026-12-28T15:00:00.000Z", seenAt: "2026-12-28T15:17:00.000Z" }]);
  expect(second.newMoves).toBe(0);
  expect(second.record.moves).toEqual(first.record.moves);
});
