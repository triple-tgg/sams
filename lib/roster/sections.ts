/**
 * Roster Platform section lists shared by the sidebar (lib/menus.ts) and the pages.
 * `labelKey` is a key in the "Menu" messages namespace; `prototype` lists the
 * ref-2 artboards each page implements (documents/roster-platform/02-roster-changes.md).
 */

export interface RosterSection {
  slug: string;
  labelKey: string;
  prototype: string[];
  /** Plan step that builds the page (documents/roster-platform/01-analysis-and-plan.md §5) */
  step: number;
}

/** Settings pages under /roster/settings/[slug] that use ROSTER_SETTINGS. Roles is separate (ROSTER_ROLES). */
export const ROSTER_SETTINGS_SECTIONS: RosterSection[] = [
  { slug: "rules", labelKey: "rosterSettingsRules", prototype: ["30"], step: 4 },
  { slug: "shifts", labelKey: "rosterSettingsShifts", prototype: ["24"], step: 4 },
  { slug: "teams", labelKey: "rosterSettingsTeams", prototype: ["24b"], step: 4 },
  { slug: "manning", labelKey: "rosterSettingsManning", prototype: ["29"], step: 4 },
  { slug: "holidays", labelKey: "rosterSettingsHolidays", prototype: ["31"], step: 4 },
  { slug: "stations", labelKey: "rosterSettingsStations", prototype: ["32", "32c"], step: 4 },
  { slug: "countries", labelKey: "rosterSettingsCountries", prototype: ["32b"], step: 7 },
  { slug: "data-sync", labelKey: "rosterSettingsDataSync", prototype: ["16"], step: 4 },
  { slug: "notifications", labelKey: "rosterSettingsNotifications", prototype: ["36"], step: 4 },
  { slug: "glossary", labelKey: "rosterSettingsGlossary", prototype: ["37"], step: 4 },
];

/** Report pages under /roster/reports/[slug]. Audit uses ROSTER_AUDIT_LOG; the others ROSTER_REPORTS. */
export const ROSTER_REPORT_SECTIONS: RosterSection[] = [
  { slug: "coverage", labelKey: "rosterReportCoverage", prototype: ["33"], step: 6 },
  { slug: "ot", labelKey: "rosterReportOt", prototype: ["33a", "33a-2"], step: 6 },
  { slug: "fairness", labelKey: "rosterReportFairness", prototype: ["33b"], step: 6 },
  { slug: "fatigue", labelKey: "rosterReportFatigue", prototype: ["33c"], step: 6 },
  { slug: "qualifications", labelKey: "rosterReportQualifications", prototype: ["33d"], step: 6 },
  { slug: "audit", labelKey: "rosterReportAudit", prototype: ["33e"], step: 6 },
];

export const findSection = (list: RosterSection[], slug: string) => list.find((s) => s.slug === slug);
