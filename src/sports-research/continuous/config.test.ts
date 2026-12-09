import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { HORIZON_GRID } from "./horizons";
import type { ContinuousConfig } from "./types";
import { validateUniverse } from "./universe";

describe("approved Sports starter configuration", () => {
  it("contains exactly 100 unique monitored stocks and the full empirical horizon spectrum", () => {
    const config = JSON.parse(readFileSync("data/sports/continuous-v1.json", "utf8")) as ContinuousConfig;
    expect(config.universe).toHaveLength(100);
    expect(new Set(config.universe.map((member) => member.ticker)).size).toBe(100);
    expect(config.catalystLinks).toEqual([]);
    expect(config.expectedNetFloor).toBe(0.0025);
    expect(config.minGrade).toBe(80);
    expect(config.slippagePerSide).toBe(0.0005);
    expect(HORIZON_GRID).toEqual([2, 3, 5, 10, 20, 40, 60, 120, 252]);
    validateUniverse(config.universe);
  });
});
