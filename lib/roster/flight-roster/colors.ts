/**
 * Colours for the Flight Roster: aircraft family (bars, swatches, hourly strips), airline dots,
 * and the staffing tone of a flight (orange = short CS or Mech, red = short both).
 * Display only: the server decides the staffing status; this maps it to a colour.
 */
import type { StaffingStatus, StaffingSummary } from "@/lib/api/roster-platform/flight-roster/types";

export interface FamilyColor {
  /** Solid colour for charts / swatches */
  hex: string;
  /** Tailwind classes for a bar or chip */
  bar: string;
  label: string;
}

export const FAMILY_COLORS: Record<string, FamilyColor> = {
  A320_FAMILY: { hex: "#2563eb", bar: "bg-blue-600 text-white", label: "A320 family" },
  B737_FAMILY: { hex: "#0d9488", bar: "bg-teal-600 text-white", label: "B737 / MAX" },
  A330_FAMILY: { hex: "#7c3aed", bar: "bg-violet-600 text-white", label: "A330" },
  A350_FAMILY: { hex: "#c026d3", bar: "bg-fuchsia-600 text-white", label: "A350" },
  B787_FAMILY: { hex: "#4f46e5", bar: "bg-indigo-600 text-white", label: "B787" },
  B777_FAMILY: { hex: "#0369a1", bar: "bg-sky-700 text-white", label: "B777" },
  ATR_FAMILY: { hex: "#65a30d", bar: "bg-lime-600 text-white", label: "ATR" },
};

export const UNKNOWN_FAMILY: FamilyColor = { hex: "#64748b", bar: "bg-slate-500 text-white", label: "Unknown type" };

export const familyColor = (familyCode: string | null | undefined): FamilyColor =>
  (familyCode && FAMILY_COLORS[familyCode]) || UNKNOWN_FAMILY;

/** Fallback family from a type code when the API did not send aircraftFamilyCode */
export function familyOfType(typeCode: string | null | undefined): string | null {
  if (!typeCode) return null;
  const c = typeCode.toUpperCase();
  if (/^A3(18|19|20|21)|^A2[01]N|^A32[01]N/.test(c)) return "A320_FAMILY";
  if (/^B73|^B3[789]M|^B7M/.test(c)) return "B737_FAMILY";
  if (/^A33|^A3[34]9/.test(c)) return "A330_FAMILY";
  if (/^A35/.test(c)) return "A350_FAMILY";
  if (/^B78/.test(c)) return "B787_FAMILY";
  if (/^B77/.test(c)) return "B777_FAMILY";
  if (/^AT[R7]/.test(c)) return "ATR_FAMILY";
  return null;
}

const AIRLINE_PALETTE = [
  "#0f172a",
  "#15803d",
  "#9ca3af",
  "#b45309",
  "#be123c",
  "#f9a8d4",
  "#1d4ed8",
  "#22c55e",
  "#6366f1",
  "#0ea5e9",
  "#a16207",
  "#7e22ce",
];

/** Stable dot colour per airline code (no airline colour in the API) */
export function airlineColor(code: string): string {
  let h = 0;
  for (let i = 0; i < code.length; i++) h = (h * 31 + code.charCodeAt(i)) >>> 0;
  return AIRLINE_PALETTE[h % AIRLINE_PALETTE.length];
}

export type StaffingTone = "ok" | "short" | "short-both" | "not-planned" | "not-required";

export function staffingTone(status: StaffingStatus): StaffingTone {
  switch (status) {
    case "SHORT_BOTH":
      return "short-both";
    case "SHORT_CS":
    case "SHORT_MECH":
      return "short";
    case "NOT_YET_PLANNED":
      return "not-planned";
    case "NOT_REQUIRED":
      return "not-required";
    default:
      return "ok";
  }
}

export const STAFFING_TONE_CLASS: Record<StaffingTone, string> = {
  ok: "border-emerald-200 bg-emerald-50 text-emerald-800",
  short: "border-orange-300 bg-orange-50 text-orange-800",
  "short-both": "border-red-300 bg-red-50 text-red-800",
  "not-planned": "border-slate-200 bg-slate-50 text-slate-600",
  "not-required": "border-slate-200 bg-slate-50 text-slate-500",
};

/** Bar outline for a flight: orange when short CS or Mech, red when short both */
export const STAFFING_OUTLINE_CLASS: Record<StaffingTone, string> = {
  ok: "",
  short: "ring-2 ring-orange-400",
  "short-both": "ring-2 ring-red-500",
  "not-planned": "",
  "not-required": "",
};

/** Which role groups are short, for chips and pills */
export function shortRoles(s: StaffingSummary): ("CS" | "MECH")[] {
  const out: ("CS" | "MECH")[] = [];
  if (s.cs.assigned < s.cs.required) out.push("CS");
  if (s.mech.assigned + s.mech.csAsMech < s.mech.required) out.push("MECH");
  return out;
}
