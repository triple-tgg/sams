/**
 * Current user (roles × stations, permissions, preferences) and the stations they may see.
 * Spec: api-spec/06-reports-and-settings.md S-01, S-02 · api-spec/00 §8 (GET /roster/stations).
 */
import { rosterGet, rosterPut } from "../common/client";
import { registerMockLoader } from "../common/mockServer";
import type { RosterMe, RosterPreferences, Station } from "../common/types";

registerMockLoader(() => import("./mock"));

export const getRosterMe = () => rosterGet<RosterMe>("/roster/me");

export const putRosterPreferences = (prefs: Partial<RosterPreferences>) =>
  rosterPut<RosterPreferences>("/roster/me/preferences", prefs);

export const getRosterStations = () => rosterGet<Station[]>("/roster/stations");
