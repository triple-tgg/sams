"use client";

/**
 * Small display pieces shared by every Flight Roster view. Display only: statuses, staffing and
 * flags come from the server (FlightRow); these components only pick a colour and a label.
 */
import { useTranslations } from "next-intl";
import { Check, Clock, CircleAlert, CircleX } from "lucide-react";
import { cn } from "@/lib/utils";
import { useRosterContext } from "@/components/roster";
import { formatStationDateTime, formatStationTime } from "@/lib/roster/time";
import {
  STAFFING_TONE_CLASS,
  familyColor,
  familyOfType,
  staffingTone,
} from "@/lib/roster/flight-roster/colors";
import type {
  AssigneeSeverity,
  AssignmentLevel,
  AssignmentRole,
  FlightFlags,
  FlightPhase,
  StaffRef,
  StaffingSummary,
} from "@/lib/api/roster-platform/flight-roster/types";

// ── AircraftTypeSwatch ─────────────────────────────────────

/** Colour square for the aircraft family, with the type code. Family falls back to the type code. */
export function AircraftTypeSwatch({
  familyCode,
  typeCode,
  showLabel = true,
  className,
}: {
  familyCode?: string | null;
  /** One code, or several joined with " / " */
  typeCode?: string | null;
  /** Show the type code (or the family label when there is no type) next to the square */
  showLabel?: boolean;
  className?: string;
}) {
  const family = familyCode ?? familyOfType(typeCode?.split("/")[0]?.trim());
  const color = familyColor(family);
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs font-medium", className)} title={color.label}>
      <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: color.hex }} aria-hidden="true" />
      {showLabel && <span>{typeCode || color.label}</span>}
    </span>
  );
}

// ── PhaseBadge ─────────────────────────────────────────────

const PHASE_CLASS: Record<FlightPhase, string> = {
  AWAITING_THF: "border-amber-300 bg-amber-50 text-amber-800",
  ON_GROUND: "border-sky-300 bg-sky-50 text-sky-800",
  INCOMING: "border-slate-200 bg-white text-slate-700",
  COMPLETED: "border-emerald-200 bg-emerald-50 text-emerald-700",
};

export function PhaseBadge({ phase, className }: { phase: FlightPhase; className?: string }) {
  const t = useTranslations("RosterPlatform.flights.phase");
  return (
    <span className={cn("inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold", PHASE_CLASS[phase], className)}>
      {t(phase)}
    </span>
  );
}

// ── StaffingPill ───────────────────────────────────────────

/** "CS 1/2 · Mech 0/1": orange when CS or Mech is short, red when both are short */
export function StaffingPill({
  staffing,
  compact = false,
  className,
}: {
  staffing: StaffingSummary;
  /** Only the short part (or a tick when covered) */
  compact?: boolean;
  className?: string;
}) {
  const t = useTranslations("RosterPlatform.flights.staffing");
  const tone = staffingTone(staffing.status);
  if (staffing.status === "NOT_YET_PLANNED" || staffing.status === "NOT_REQUIRED") {
    return (
      <span className={cn("inline-flex items-center rounded-md border px-2 py-0.5 text-[11px]", STAFFING_TONE_CLASS[tone], className)}>
        {staffing.status === "NOT_YET_PLANNED" ? t("notPlanned") : t("notRequired")}
      </span>
    );
  }
  const parts: string[] = [];
  const showCs = staffing.cs.required > 0 && (!compact || staffing.cs.assigned < staffing.cs.required);
  const mechAssigned = staffing.mech.assigned + staffing.mech.csAsMech;
  const showMech = staffing.mech.required > 0 && (!compact || mechAssigned < staffing.mech.required);
  if (showCs) parts.push(t("cs", { assigned: staffing.cs.assigned, required: staffing.cs.required }));
  if (showMech) parts.push(t("mech", { assigned: mechAssigned, required: staffing.mech.required }));
  return (
    <span
      className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-medium", STAFFING_TONE_CLASS[tone], className)}
      title={t(`status.${staffing.status}`)}
    >
      {tone === "ok" && <Check className="h-3 w-3" aria-hidden="true" />}
      {parts.length ? parts.join(" · ") : t("status.COVERED")}
      {staffing.mech.csAsMech > 0 && !compact && <span className="opacity-80">({t("csAsMech", { count: staffing.mech.csAsMech })})</span>}
    </span>
  );
}

// ── FlagChips ──────────────────────────────────────────────

export type FlagChipKey =
  | "delayed"
  | "aog"
  | "overnight"
  | "carriedOver"
  | "cancelled"
  | "notServiced"
  | "changedToday"
  | "planning"
  | "pendingProposal"
  | "dataIncomplete";

const FLAG_ORDER: FlagChipKey[] = [
  "aog",
  "cancelled",
  "notServiced",
  "pendingProposal",
  "delayed",
  "overnight",
  "carriedOver",
  "changedToday",
  "planning",
  "dataIncomplete",
];

const FLAG_CLASS: Record<FlagChipKey, string> = {
  aog: "border-red-300 bg-red-600 text-white",
  cancelled: "border-slate-300 bg-slate-100 text-slate-600 line-through",
  notServiced: "border-slate-300 bg-slate-100 text-slate-700",
  pendingProposal: "border-purple-300 bg-purple-50 text-purple-800",
  delayed: "border-orange-300 bg-orange-50 text-orange-800",
  overnight: "border-indigo-200 bg-indigo-50 text-indigo-800",
  carriedOver: "border-slate-200 bg-slate-50 text-slate-600",
  changedToday: "border-amber-300 bg-amber-50 text-amber-800",
  planning: "border-sky-300 bg-sky-50 text-sky-800",
  dataIncomplete: "border-rose-200 bg-rose-50 text-rose-700",
};

const flagOn = (f: FlightFlags): Record<FlagChipKey, boolean> => ({
  delayed: f.isDelayed,
  aog: f.isAog,
  overnight: f.isOvernight,
  carriedOver: f.carriedOver,
  cancelled: f.isCancelled,
  notServiced: f.isNotServiced,
  changedToday: f.hasDayException,
  planning: f.isPlanning,
  pendingProposal: f.hasPendingServiceProposal,
  dataIncomplete: f.dataIncomplete,
});

/** Tags of a flight: Delayed, AOG, Overnight, Not serviced, Changed for today, Planning "P" … */
export function FlagChips({
  flags,
  only,
  className,
}: {
  flags: FlightFlags;
  /** Limit to these tags (default: all that are on) */
  only?: FlagChipKey[];
  className?: string;
}) {
  const t = useTranslations("RosterPlatform.flights.flags");
  const on = flagOn(flags);
  const keys = FLAG_ORDER.filter((k) => on[k] && (!only || only.includes(k)));
  if (!keys.length) return null;
  return (
    <span className={cn("inline-flex flex-wrap items-center gap-1", className)}>
      {keys.map((k) => (
        <span
          key={k}
          className={cn("inline-flex items-center rounded border px-1.5 py-px text-[10px] font-semibold leading-4", FLAG_CLASS[k])}
          title={k === "planning" ? t("planningHint") : undefined}
        >
          {k === "delayed" && flags.delayMin ? t("delayedBy", { minutes: flags.delayMin }) : t(k)}
        </span>
      ))}
    </span>
  );
}

// ── StaffChip ──────────────────────────────────────────────

const CHECK_ICON: Record<AssigneeSeverity, typeof Check> = { PASS: Check, WARN: CircleAlert, BLOCK: CircleX };
const CHECK_CLASS: Record<AssigneeSeverity, string> = {
  PASS: "text-emerald-600",
  WARN: "text-amber-600",
  BLOCK: "text-red-600",
};

/** Short name + role, with the acknowledgement state and the person's check result */
export function StaffChip({
  staff,
  role,
  acknowledged,
  checkSeverity,
  level,
  onClick,
  className,
}: {
  staff: StaffRef;
  role?: AssignmentRole;
  /** undefined = do not show the acknowledgement state */
  acknowledged?: boolean;
  checkSeverity?: AssigneeSeverity;
  /** FORECAST shows dashed */
  level?: AssignmentLevel;
  /** Makes the chip a button (e.g. open "change person") */
  onClick?: () => void;
  className?: string;
}) {
  const t = useTranslations("RosterPlatform.flights");
  const Icon = checkSeverity ? CHECK_ICON[checkSeverity] : null;
  const title = [
    staff.nameEn ?? staff.shortName,
    role ? t(`role.${role}`) : null,
    level ? t(`level.${level}`) : null,
    acknowledged === undefined ? null : acknowledged ? t("staff.acknowledged") : t("staff.notAcknowledged"),
    checkSeverity ? t(`staff.check.${checkSeverity}`) : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const body = (
    <>
      {role && (
        <span className={cn("rounded px-1 text-[10px] font-bold", role === "MECH" ? "bg-slate-200 text-slate-700" : role === "CS_AS_MECH" ? "bg-amber-100 text-amber-800" : "bg-blue-100 text-blue-800")}>
          {t(`role.${role}`)}
        </span>
      )}
      <span className="truncate">{staff.shortName}</span>
      {staff.isOjt && <span className="text-[10px] font-semibold text-muted-foreground">{t("staff.ojt")}</span>}
      {acknowledged === false && <Clock className="h-3 w-3 shrink-0 text-orange-500" aria-label={t("staff.notAcknowledged")} />}
      {Icon && checkSeverity !== "PASS" && <Icon className={cn("h-3 w-3 shrink-0", CHECK_CLASS[checkSeverity!])} aria-hidden="true" />}
    </>
  );
  const cls = cn(
    "inline-flex max-w-full items-center gap-1 rounded-md border bg-card px-1.5 py-0.5 text-xs",
    level === "FORECAST" ? "border-dashed border-slate-300" : "border-border",
    onClick && "hover:bg-muted focus:outline-none focus:ring-2 focus:ring-primary/30",
    className,
  );
  return onClick ? (
    <button type="button" onClick={onClick} className={cls} title={title}>
      {body}
    </button>
  ) : (
    <span className={cls} title={title}>
      {body}
    </span>
  );
}

// ── TimeCell ───────────────────────────────────────────────

/**
 * A station time: actual when there is one, else estimated (orange when it differs from the
 * schedule, with the scheduled time struck through), else scheduled. Uses the LT / UTC switch.
 */
export function TimeCell({
  scheduled,
  estimated,
  actual,
  timezone,
  showDate = false,
  className,
}: {
  scheduled?: string | null;
  estimated?: string | null;
  actual?: string | null;
  /** Station zone; defaults to the selected station (pass it on multi-station lists) */
  timezone?: string;
  /** Adds "17 Dec" when the time is on another day than `showDate` (a station date "YYYY-MM-DD") */
  showDate?: string | false;
  className?: string;
}) {
  const t = useTranslations("RosterPlatform.flights.time");
  const ctx = useRosterContext();
  const tz = timezone ?? ctx.timezone;
  const basis = ctx.timeDisplay;
  const other = basis === "LT" ? "UTC" : "LT";
  const fmt = (v?: string | null) => formatStationTime(v, tz, basis);
  const dayOf = (v?: string | null) =>
    showDate && v && formatStationDateTime(v, tz, basis, "YYYY-MM-DD") !== showDate ? formatStationDateTime(v, tz, basis, "DD MMM") : "";
  const tip = (label: string, v?: string | null) => (v ? `${label}: ${formatStationDateTime(v, tz, other, "DD-MMM HH:mm")} ${other}` : "");

  if (actual) {
    return (
      <span className={cn("inline-flex items-baseline gap-1 font-mono text-xs font-semibold text-foreground", className)} title={tip(t("act"), actual)}>
        <span className="text-[9px] font-sans font-bold text-emerald-700">{t("act")}</span>
        {fmt(actual)}
        {dayOf(actual) && <span className="text-[10px] font-sans text-muted-foreground">{dayOf(actual)}</span>}
      </span>
    );
  }
  const changed = !!estimated && !!scheduled && fmt(estimated) !== fmt(scheduled);
  if (changed) {
    return (
      <span className={cn("inline-flex items-baseline gap-1 font-mono text-xs", className)} title={tip(t("est"), estimated)}>
        <span className="text-muted-foreground line-through">{fmt(scheduled)}</span>
        <span className="font-semibold text-orange-700">{fmt(estimated)}</span>
        {dayOf(estimated) && <span className="text-[10px] font-sans text-muted-foreground">{dayOf(estimated)}</span>}
      </span>
    );
  }
  const v = scheduled ?? estimated;
  return (
    <span className={cn("inline-flex items-baseline gap-1 font-mono text-xs text-foreground", className)} title={tip(t("est"), v)}>
      {fmt(v) || "—"}
      {dayOf(v) && <span className="text-[10px] font-sans text-muted-foreground">{dayOf(v)}</span>}
    </span>
  );
}
