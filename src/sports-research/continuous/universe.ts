import type { RoleExposure, UniverseMember } from "./types";

/** All active exposures are evaluated; categories are tags, not walls between companies. */
export function activeRoleExposures(member: UniverseMember, date: string): RoleExposure[] {
  const exposures = member.roles?.length ? member.roles : [{
    role: member.role,
    primary: true,
    eligibleFrom: member.eligibleFrom,
    eligibleTo: member.eligibleTo,
    basis: member.basis,
  }];
  return exposures.filter((exposure) => date >= exposure.eligibleFrom && (exposure.eligibleTo === null || date <= exposure.eligibleTo));
}

export function validateUniverse(members: UniverseMember[]): void {
  const tickers = new Set<string>();
  for (const member of members) {
    if (!/^[A-Z][A-Z0-9.-]{0,14}$/.test(member.ticker)) throw new Error(`Invalid universe ticker: ${member.ticker}`);
    if (tickers.has(member.ticker)) throw new Error(`Duplicate universe ticker: ${member.ticker}`);
    tickers.add(member.ticker);
    if (!member.basis.trim()) throw new Error(`Universe basis missing: ${member.ticker}`);
    const exposures = member.roles?.length ? member.roles : activeRoleExposures(member, member.eligibleFrom);
    if (exposures.length === 0) throw new Error(`Universe role missing: ${member.ticker}`);
    if (exposures.filter((exposure) => exposure.primary).length !== 1) throw new Error(`Exactly one primary role required: ${member.ticker}`);
    for (const exposure of exposures) {
      if (!exposure.basis.trim()) throw new Error(`Role basis missing: ${member.ticker}/${exposure.role}`);
      if (exposure.eligibleTo !== null && exposure.eligibleTo < exposure.eligibleFrom) throw new Error(`Invalid role interval: ${member.ticker}/${exposure.role}`);
    }
  }
}
