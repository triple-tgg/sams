/**
 * Shared lookups and global search (api-spec/00 §8).
 */
import { rosterGet, toQuery } from "../common/client";
import { registerMockLoader } from "../common/mockServer";

registerMockLoader(() => import("./mock"));

export interface ReasonCode {
  code: string;
  /** English label; the API may send a code only, so screens fall back to the code */
  label: string;
  /** The user must type a text when this reason is chosen (e.g. "OTHER") */
  requiresText: boolean;
}

export type SearchHitKind = "STAFF" | "LICENSE" | "FLIGHT" | "REGISTRATION";

export interface SearchHit {
  kind: SearchHitKind;
  id: string;
  title: string;
  subtitle?: string;
  stationCode?: string;
  /** App route to open, e.g. "/roster/staff/2001" */
  href: string;
}

/** Reason codes for a context such as REASSIGN, SWAP, OVERRIDE, POST_PUBLISH_EDIT */
export const getReasonCodes = (context: string) => rosterGet<ReasonCode[]>(`/roster/lookups/reason-codes${toQuery({ context })}`);

/** Ctrl K search: people, IDs, licences, flights, registrations */
export const searchRoster = (q: string) => rosterGet<SearchHit[]>(`/roster/search${toQuery({ q })}`);
