import type { CompanyRole } from "./formula-v0";
import type { Snapshot } from "./storage";

export interface ReplayEvent {
  key: string;
  name: string;
  league: string;
  stage: string;
  occurredDate: string;
  announcedDate: string | null;
  availabilityStatus: string;
}

/** A reviewed, event-scoped hypothesis; it never expands a one-day announcement into perpetual rights. */
export interface ReplayCandidate {
  key: string;
  eventKey: string;
  ticker: string;
  role: CompanyRole;
  relationshipKey: string;
  relationshipAnnouncedDate: string;
  exposureValidFrom: string;
  exposureValidTo: string | null;
  parentEvidenceStatus: "verified" | "unverified_missing";
  exposureEvidenceStatus: "verified" | "unverified_missing";
  peers: string[];
}

export interface ReplayConfig {
  key: string;
  methodologyVersion: string;
  startDate: string;
  endDate: string;
  startingCash: string;
  marketTicker: string;
  atrSessions: number;
  atrStopMultiple: number;
  baselineWindows: number;
  matchedWindows: number;
  events: ReplayEvent[];
  candidates: ReplayCandidate[];
}

export interface StudyControls {
  status: "resolved" | "unresolved";
  missing: string[];
  rawReturn: number | null;
  marketReturn: number | null;
  peerReturn: number | null;
  ownNormalReturn: number | null;
  matchedNonEventReturn: number | null;
  marketAdjustedReturn: number | null;
  peerAdjustedReturn: number | null;
  ownNormalAdjustedReturn: number | null;
  matchedAdjustedReturn: number | null;
  entryVolumeRatio: number | null;
  atr: number | null;
  maturityDate: string | null;
}

export interface ReplayRecord {
  category: "formulas" | "scores" | "rankings" | "evaluations" | "components" | "holdings" | "pnl" | "runs" | "universe";
  key: string;
  payload: Snapshot;
}

export interface ReplayResult {
  records: ReplayRecord[];
  counts: {
    sessions: number;
    candidates: number;
    signals: number;
    executed: number;
    capitalConstrained: number;
    unresolvedStudies: number;
    openHoldings: number;
  };
}
