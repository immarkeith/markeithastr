/** Shared by every researcher; ownership is not evidence of a commercial contract. */
export const RELATIONSHIP_TYPES = [
  "ownership", "broadcasting", "sponsorship", "licensing", "supplier", "naming_rights",
  "distribution", "joint_venture", "commercial_partnership",
] as const;

export interface TickerTransition {
  continuity_id: string;
  predecessor_entity: string;
  successor_entity: string;
  previous_ticker: string;
  next_ticker: string;
  effective_date: string;
  transition_type: "rename" | "merger_successor";
  source_key: string;
}

export function isCalendarDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}

export function validateTransition(transition: TickerTransition): void {
  const required = [transition.continuity_id, transition.source_key, transition.predecessor_entity, transition.successor_entity, transition.previous_ticker, transition.next_ticker];
  if (required.some((value) => typeof value !== "string" || !value.trim()) || transition.previous_ticker === transition.next_ticker || !isCalendarDate(transition.effective_date) || !["rename", "merger_successor"].includes(transition.transition_type)) throw new Error("Cited, effective-dated ticker transition required");
  if (transition.transition_type === "rename" && transition.predecessor_entity !== transition.successor_entity) throw new Error("A rename must retain corporate identity");
  if (transition.transition_type === "merger_successor" && transition.predecessor_entity === transition.successor_entity) throw new Error("A merger successor must preserve distinct legal identities");
}

/** Only resolve the successor period; predecessor listing starts need their own evidence. */
export function successorTickerAsOf(transition: TickerTransition, date: string): string | null {
  validateTransition(transition);
  if (!isCalendarDate(date)) throw new Error("Valid historical date required");
  return date >= transition.effective_date ? transition.next_ticker : null;
}