/**
 * Role × station access for the Roster Platform (api-spec/00 §3.1, 06 appendix A).
 * The server checks every request again; this only decides which buttons to show.
 */
import type { RosterMe, RosterRole } from "@/lib/api/roster-platform/common/types";

const coversStation = (stationCodes: string[], stationCode: string | null | undefined) =>
  stationCodes.includes("*") || (!!stationCode && stationCodes.includes(stationCode));

/**
 * True when the user holds the action permission for the station.
 * `ownerRole` limits approvals to items owned by one of the grant's owner roles (rules, assumptions).
 * A null station means "any station" (e.g. a page that lists all stations).
 */
export function canDo(
  me: RosterMe | null | undefined,
  code: string,
  stationCode?: string | null,
  ownerRole?: RosterRole | string,
): boolean {
  if (!me) return false;
  return me.permissions.some((p) => {
    if (p.code !== code) return false;
    if (stationCode !== null && stationCode !== undefined && !coversStation(p.stationCodes, stationCode)) return false;
    if (ownerRole && p.ownerRoles && !p.ownerRoles.includes(ownerRole)) return false;
    return true;
  });
}

/** True when the user has the role at the station (acting roles past validTo are not sent by the server) */
export function hasRole(me: RosterMe | null | undefined, role: RosterRole, stationCode?: string | null): boolean {
  if (!me) return false;
  return me.roles.some((r) => r.role === role && (stationCode == null || coversStation(r.stationCodes, stationCode)));
}

/** Stations the user may see with a permission: "*" means all of `allStationCodes` */
export function stationsFor(me: RosterMe | null | undefined, code: string, allStationCodes: string[]): string[] {
  if (!me) return [];
  const grants = me.permissions.filter((p) => p.code === code);
  if (grants.some((p) => p.stationCodes.includes("*"))) return allStationCodes;
  const allowed = new Set(grants.flatMap((p) => p.stationCodes));
  return allStationCodes.filter((s) => allowed.has(s));
}
