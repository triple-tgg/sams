// Mock data for /roster/me and /roster/stations (mock mode only). Names and numbers are made up.
import { mockOk, mockRoute } from "../common/mockServer";
import type { RosterMe, RosterPreferences, Station } from "../common/types";

export const MOCK_STATIONS: Station[] = [
  { code: "BKK", name: "Suvarnabhumi", countryCode: "TH", timezone: "Asia/Bangkok", status: "ACTIVE" },
  { code: "DMK", name: "Don Mueang", countryCode: "TH", timezone: "Asia/Bangkok", status: "ACTIVE" },
  { code: "HKT", name: "Phuket", countryCode: "TH", timezone: "Asia/Bangkok", status: "ACTIVE" },
  { code: "CNX", name: "Chiang Mai", countryCode: "TH", timezone: "Asia/Bangkok", status: "ACTIVE" },
  { code: "HDY", name: "Hat Yai", countryCode: "TH", timezone: "Asia/Bangkok", status: "ACTIVE" },
  { code: "KBV", name: "Krabi", countryCode: "TH", timezone: "Asia/Bangkok", status: "ACTIVE" },
  { code: "CEI", name: "Chiang Rai", countryCode: "TH", timezone: "Asia/Bangkok", status: "ACTIVE" },
  { code: "FUK", name: "Fukuoka", countryCode: "JP", timezone: "Asia/Tokyo", status: "SETUP", goLiveDate: "2027-04-01" },
];

const preferences: RosterPreferences = { lang: "en", timeDisplay: "LT", defaultStationCode: "BKK", landing: "OPS_ALL_STATIONS" };

export const MOCK_ME: RosterMe = {
  user: { userId: 501, staffId: 1001, employeeNo: "P0101", nameTh: "วรเชษฐ์ พ.", nameEn: "Worachet P." },
  roles: [
    { role: "PLANNER", stationCodes: ["*"], isActing: false, validFrom: null, validTo: null, source: "SSO" },
    {
      role: "STATION_MANAGER",
      stationCodes: ["HKT"],
      isActing: true,
      validFrom: "2026-12-01",
      validTo: "2026-12-31",
      source: "PLATFORM",
    },
  ],
  permissions: [
    { code: "ROSTER_VIEW", stationCodes: ["*"] },
    { code: "ROSTER_EDIT", stationCodes: ["*"] },
    { code: "ROSTER_PUBLISH", stationCodes: ["*"] },
    { code: "ROSTER_APPROVE", stationCodes: ["HKT"] },
    { code: "ASSIGNMENT_EDIT", stationCodes: ["*"] },
    { code: "FLIGHT_STATUS_EDIT", stationCodes: ["*"] },
    { code: "SWAP_APPROVE", stationCodes: ["HKT"] },
    { code: "OT_APPROVE", stationCodes: ["HKT"] },
    { code: "RULE_PROPOSE", stationCodes: ["*"] },
    { code: "RULE_APPROVE", stationCodes: ["*"], ownerRoles: ["PLANNING"] },
    // Settings: the demo user holds more than a real planner would, so every button can be reviewed
    ...["SOFT_WEIGHT_EDIT", "SHIFT_SETUP_EDIT", "SHIFT_CODE_APPROVE", "TEAM_EDIT", "MANNING_EDIT", "MANNING_APPROVE", "HOLIDAY_SETTING_EDIT", "STATION_PROFILE_EDIT", "COUNTRY_EDIT", "EMPLOYMENT_GROUP_EDIT", "STATION_ACTIVATE", "ROLE_ASSIGN", "ROLE_APPROVE", "DATA_ISSUE_NOTIFY", "NOTIFICATION_SETTING_EDIT", "NOTIFICATION_MANUAL_RECORD"].map((code) => ({ code, stationCodes: ["*"] })),
    { code: "MANPOWER_EDIT", stationCodes: ["*"] },
    { code: "REPORT_VIEW", stationCodes: ["*"] },
    { code: "REPORT_PERSONAL_VIEW", stationCodes: ["*"] },
    {
      code: "AUDIT_VIEW",
      stationCodes: ["*"],
      categories: ["ROSTER", "ASSIGNMENT", "RULE", "SETTING", "DATA", "NOTIFICATION", "REQUEST"],
    },
  ],
  menus: [],
  preferences,
  viewLabel: "PLANNER",
};

mockRoute("GET", "/roster/me", () => mockOk({ ...MOCK_ME, preferences: { ...preferences } }));

mockRoute("PUT", "/roster/me/preferences", ({ body }) => {
  Object.assign(preferences, body ?? {});
  return mockOk({ ...preferences });
});

mockRoute("GET", "/roster/stations", () => mockOk(MOCK_STATIONS));
