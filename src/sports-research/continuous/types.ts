import type { CompanyRole } from "../formula-v0";
import type { SetupName, SetupParams } from "./setups";

export type ResearchRole = CompanyRole | "equipment" | "gaming";

export interface RoleExposure {
  role: ResearchRole;
  primary: boolean;
  eligibleFrom: string;
  eligibleTo: string | null;
  basis: string;
}

export interface UniverseMember {
  ticker: string;
  /** Compact starter classification. Full time-scoped multi-role histories use roles. */
  role: ResearchRole;
  roles?: RoleExposure[];
  eligibleFrom: string;
  eligibleTo: string | null;
  basis: string;
}

/** Event-scoped exposure; catalyst strategies run only when both evidence statuses are verified and the facts were available. */
export interface CatalystLink {
  key: string;
  ticker: string;
  eventKey: string;
  occurredDate: string;
  scheduleAvailableDate: string | null;
  relationshipAvailableDate: string | null;
  parentEvidenceStatus: "verified" | "unverified_missing";
  exposureEvidenceStatus: "verified" | "unverified_missing";
}

export interface ContinuousConfig {
  key: string;
  methodologyVersion: string;
  startDate: string;
  endDate: string;
  marketTicker: string;
  slippagePerSide: number;
  initialStopAtr: number;
  trailStopAtr: number;
  minSetupObservations: number;
  gradeLookbackSessions: number;
  minGradeSamples: number;
  expectedNetFloor: number;
  minGrade: number;
  preEventSessions: number;
  setupParams: SetupParams;
  universe: UniverseMember[];
  catalystLinks: CatalystLink[];
}

export interface Trade {
  key: string;
  setup: SetupName;
  ticker: string;
  role: ResearchRole;
  signalDate: string;
  entryDate: string;
  entryOpen: number;
  initialStop: number;
  scheduledHorizon: number;
  exitDate: string | null;
  exitPrice: number | null;
  exitReason: string;
  extended: boolean;
  activationDate: string | null;
  actualSessions: number;
  missingBarDates: string[];
  grossReturn: number;
  netReturn: number;
  /** [date, gross value, net value] per held session; values are per one share. */
  marks: Array<[string, number, number]>;
}
