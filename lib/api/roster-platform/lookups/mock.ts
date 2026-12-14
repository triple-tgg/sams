// Mock lookups and search (mock mode only). Names are made up.
import { mockOk, mockRoute } from "../common/mockServer";
import { allStaff } from "../flight-roster/mockData";
import type { ReasonCode, SearchHit } from "./api";

const REASONS: Record<string, ReasonCode[]> = {
  DEFAULT: [
    { code: "AOG", label: "AOG / aircraft defect", requiresText: false },
    { code: "DELAY", label: "Flight delay", requiresText: false },
    { code: "SICK", label: "Sick / emergency leave", requiresText: false },
    { code: "QUALIFICATION", label: "Qualification mismatch", requiresText: false },
    { code: "WORKLOAD", label: "Workload balance", requiresText: false },
    { code: "OTHER", label: "Other", requiresText: true },
  ],
  ROSTER_EDIT: [
    { code: "STAFF_SHORTAGE", label: "Staff shortage", requiresText: false },
    { code: "SICK", label: "Sick / emergency leave", requiresText: false },
    { code: "TRAINING", label: "Training", requiresText: false },
    { code: "SEASONAL_SUPPORT", label: "Seasonal support", requiresText: false },
    { code: "STAFF_REQUEST", label: "Staff request", requiresText: false },
    { code: "OTHER", label: "Other", requiresText: true },
  ],
  ROSTER_REJECT: [
    { code: "FAIRNESS", label: "Not fair enough (nights / OT)", requiresText: false },
    { code: "COVERAGE", label: "Coverage is not enough", requiresText: false },
    { code: "OTHER", label: "Other", requiresText: true },
  ],
  REQUEST_DECLINE: [
    { code: "COVERAGE", label: "Coverage is not enough", requiresText: false },
    { code: "NOT_NEEDED", label: "No longer needed", requiresText: false },
    { code: "MISTAKE", label: "Entered by mistake", requiresText: false },
    { code: "OTHER", label: "Other", requiresText: true },
  ],
  SWAP: [
    { code: "PERSONAL", label: "Personal", requiresText: false },
    { code: "TRAINING", label: "Training", requiresText: false },
    { code: "STAFF_REQUEST", label: "Staff request", requiresText: false },
    { code: "OTHER", label: "Other", requiresText: true },
  ],
  SETTING: [
    { code: "POLICY", label: "Policy change", requiresText: false },
    { code: "INTERPRETATION", label: "Interpretation is not agreed", requiresText: false },
    { code: "ACCEPTED_GAP", label: "Gap is accepted", requiresText: false },
    { code: "MISTAKE", label: "Entered by mistake", requiresText: false },
    { code: "OTHER", label: "Other", requiresText: true },
  ],
  ACCESS: [
    { code: "ACTING", label: "Acting for someone on leave", requiresText: false },
    { code: "NEW_POSITION", label: "New position", requiresText: false },
    { code: "LEFT_POSITION", label: "Left the position", requiresText: false },
    { code: "OTHER", label: "Other", requiresText: true },
  ],
  MANPOWER_DECISION: [
    { code: "BUDGET", label: "Budget", requiresText: false },
    { code: "AWAITING_SCHEDULE", label: "Waiting for the flight schedule", requiresText: false },
    { code: "SHIFT_LIMIT", label: "13-hour shift limit", requiresText: false },
    { code: "POLICY", label: "Management policy", requiresText: false },
    { code: "OTHER", label: "Other", requiresText: true },
  ],
  EVENT_CLOSE: [
    { code: "RESOLVED", label: "Work finished", requiresText: false },
    { code: "NO_STAFF", label: "No staff found", requiresText: false },
    { code: "NOT_NEEDED", label: "No longer needed", requiresText: false },
    { code: "OTHER", label: "Other", requiresText: true },
  ],
};

const HITS: SearchHit[] = [
  {
    kind: "FLIGHT",
    id: "PR730",
    title: "PR730 / PR731",
    subtitle: "BKK · A321 · RP-XXP",
    stationCode: "BKK",
    href: "/roster/flights?station=BKK&q=PR730",
  },
  {
    kind: "REGISTRATION",
    id: "RP-XXP",
    title: "RP-XXP",
    subtitle: "A321 · Philippine Airlines",
    href: "/roster/flights?station=BKK&q=RP-XXP",
  },
];

mockRoute("GET", "/roster/lookups/reason-codes", ({ query }) => mockOk(REASONS[query.context ?? ""] ?? REASONS.DEFAULT));

mockRoute("GET", "/roster/search", ({ query }) => {
  const q = (query.q ?? "").trim().toLowerCase();
  if (!q) return mockOk([]);
  const people = allStaff().map((s): SearchHit => ({ kind: "STAFF", id: String(s.staffId), title: s.nameEn, subtitle: [s.employeeNo, s.position, s.licenseNo, s.stationCode].filter(Boolean).join(" · "), stationCode: s.stationCode, href: `/roster/staff/${s.staffId}` }));
  return mockOk([...people, ...HITS].filter((h) => `${h.id} ${h.title} ${h.subtitle ?? ""}`.toLowerCase().includes(q)).slice(0, 20));
});
