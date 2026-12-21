/**
 * Station time for the Roster Platform. The API stores UTC; screens show the station's
 * local time (its IANA zone), or UTC when the user switches. This differs from the rest of
 * SAMS, which shows the browser's local time.
 */
import dayjs from "dayjs";
import "@/lib/dayjs"; // registers utc + timezone plugins
import type { TimeDisplay } from "@/lib/api/roster-platform/common/types";

export const DEFAULT_TIMEZONE = "Asia/Bangkok";

const inZone = (utc: string, timezone: string, display: TimeDisplay) => {
  const d = dayjs.utc(utc);
  return display === "UTC" ? d : d.tz(timezone);
};

/** Formats a UTC date-time for display, e.g. "17-Nov-2026 12:20". Empty string for missing / invalid input. */
export function formatStationDateTime(
  utc: string | null | undefined,
  timezone: string,
  display: TimeDisplay = "LT",
  format = "DD-MMM-YYYY HH:mm",
): string {
  if (!utc) return "";
  const d = dayjs.utc(utc);
  if (!d.isValid()) return "";
  return inZone(utc, timezone, display).format(format);
}

export const formatStationTime = (utc: string | null | undefined, timezone: string, display: TimeDisplay = "LT") =>
  formatStationDateTime(utc, timezone, display, "HH:mm");

/** Station-local date ("YYYY-MM-DD") of a UTC date-time */
export const toStationDate = (utc: string, timezone: string) => dayjs.utc(utc).tz(timezone).format("YYYY-MM-DD");

/** Today's date at the station */
export const stationToday = (timezone: string, now: Date = new Date()) => dayjs(now).tz(timezone).format("YYYY-MM-DD");

/** UTC ISO ("...Z") of a station-local date and "HH:mm" time */
export function stationLocalToUtc(date: string, time: string, timezone: string): string {
  return dayjs.tz(`${date} ${time}`, "YYYY-MM-DD HH:mm", timezone).utc().format("YYYY-MM-DDTHH:mm:ss[Z]");
}

/** "UTC+7", "UTC+9", "UTC+5:30" for a zone at a given moment */
export function utcOffsetLabel(timezone: string, at: Date = new Date()): string {
  const minutes = dayjs(at).tz(timezone).utcOffset();
  const sign = minutes < 0 ? "-" : "+";
  const abs = Math.abs(minutes);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return `UTC${sign}${h}${m ? `:${String(m).padStart(2, "0")}` : ""}`;
}

/** Minutes → "7h 30m" / "45m" / "8h" for hour totals */
export function formatDuration(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined || Number.isNaN(minutes)) return "";
  const sign = minutes < 0 ? "-" : "";
  const abs = Math.abs(Math.round(minutes));
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  if (!h) return `${sign}${m}m`;
  return m ? `${sign}${h}h ${m}m` : `${sign}${h}h`;
}
