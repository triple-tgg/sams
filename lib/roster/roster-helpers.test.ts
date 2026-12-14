import { describe, expect, it } from "vitest";
import type { CheckResult, RosterMe } from "@/lib/api/roster-platform/common/types";
import {
  formatDuration,
  formatStationDateTime,
  formatStationTime,
  stationLocalToUtc,
  stationToday,
  toStationDate,
  utcOffsetLabel,
} from "./time";
import { canDo, hasRole, stationsFor } from "./access";
import { blockingItems, checkAction, itemsNeedingReason, reasonsComplete, sortCheckItems } from "./checkResult";
import { freshnessOf } from "./freshness";
import { ROSTER_REPORT_SECTIONS, ROSTER_SETTINGS_SECTIONS, findSection } from "./sections";

describe("station time", () => {
  it("shows station local time, not the browser's", () => {
    // 05:20Z is 12:20 in Bangkok (UTC+7) and 14:20 in Fukuoka (UTC+9)
    expect(formatStationTime("2026-11-17T05:20:00Z", "Asia/Bangkok")).toBe("12:20");
    expect(formatStationTime("2026-11-17T05:20:00Z", "Asia/Tokyo")).toBe("14:20");
    expect(formatStationTime("2026-11-17T05:20:00Z", "Asia/Tokyo", "UTC")).toBe("05:20");
    expect(formatStationDateTime("2026-11-17T05:20:00Z", "Asia/Bangkok")).toBe("17-Nov-2026 12:20");
  });

  it("returns an empty string for missing or invalid values", () => {
    expect(formatStationDateTime(null, "Asia/Bangkok")).toBe("");
    expect(formatStationDateTime("not a date", "Asia/Bangkok")).toBe("");
  });

  it("moves the date across midnight by the station zone", () => {
    expect(toStationDate("2026-11-17T18:30:00Z", "Asia/Bangkok")).toBe("2026-11-18");
    expect(stationToday("Asia/Tokyo", new Date("2026-11-17T16:00:00Z"))).toBe("2026-11-18");
  });

  it("converts a station date and time to UTC", () => {
    expect(stationLocalToUtc("2026-11-18", "00:30", "Asia/Bangkok")).toBe("2026-11-17T17:30:00Z");
  });

  it("labels the zone offset", () => {
    expect(utcOffsetLabel("Asia/Bangkok")).toBe("UTC+7");
    expect(utcOffsetLabel("Asia/Kolkata")).toBe("UTC+5:30");
  });

  it("formats durations in minutes", () => {
    expect(formatDuration(450)).toBe("7h 30m");
    expect(formatDuration(480)).toBe("8h");
    expect(formatDuration(45)).toBe("45m");
    expect(formatDuration(null)).toBe("");
  });
});

describe("role × station access", () => {
  const me = {
    roles: [
      { role: "PLANNER", stationCodes: ["*"], isActing: false, validFrom: null, validTo: null, source: "SSO" },
      { role: "STATION_MANAGER", stationCodes: ["HKT"], isActing: true, validFrom: null, validTo: null, source: "PLATFORM" },
    ],
    permissions: [
      { code: "ROSTER_EDIT", stationCodes: ["*"] },
      { code: "ROSTER_APPROVE", stationCodes: ["HKT"] },
      { code: "RULE_APPROVE", stationCodes: ["*"], ownerRoles: ["PLANNER"] },
    ],
  } as unknown as RosterMe;

  it("checks the station of a grant", () => {
    expect(canDo(me, "ROSTER_EDIT", "BKK")).toBe(true);
    expect(canDo(me, "ROSTER_APPROVE", "HKT")).toBe(true);
    expect(canDo(me, "ROSTER_APPROVE", "BKK")).toBe(false);
    expect(canDo(me, "OT_APPROVE", "HKT")).toBe(false);
    expect(canDo(null, "ROSTER_EDIT", "BKK")).toBe(false);
  });

  it("limits approvals to the owner roles of the grant", () => {
    expect(canDo(me, "RULE_APPROVE", "BKK", "PLANNER")).toBe(true);
    expect(canDo(me, "RULE_APPROVE", "BKK", "QA")).toBe(false);
  });

  it("finds roles and the stations a permission covers", () => {
    expect(hasRole(me, "STATION_MANAGER", "HKT")).toBe(true);
    expect(hasRole(me, "STATION_MANAGER", "BKK")).toBe(false);
    expect(stationsFor(me, "ROSTER_APPROVE", ["BKK", "HKT", "CNX"])).toEqual(["HKT"]);
    expect(stationsFor(me, "ROSTER_EDIT", ["BKK", "HKT"])).toEqual(["BKK", "HKT"]);
  });
});

describe("rule check results", () => {
  const result = (outcome: CheckResult["outcome"], items: CheckResult["items"]): CheckResult => ({
    outcome,
    ruleSetVersion: "BKK-v3",
    checkedAt: "2026-11-17T05:20:00Z",
    items,
  });
  const warn = { gate: 2, ruleCode: "OVERLAP", severity: "WARN" as const, canOverrideWithReason: true };
  const block = { gate: null, ruleCode: "REST_BETWEEN_SHIFTS", severity: "BLOCK" as const, canOverrideWithReason: false };
  const info = { gate: 4, ruleCode: "RECENCY", severity: "INFO" as const, canOverrideWithReason: false };

  it("maps the outcome to what the confirm button does", () => {
    expect(checkAction(null)).toBe("SAVE");
    expect(checkAction(result("PASS", [info]))).toBe("SAVE");
    expect(checkAction(result("WARN", [warn]))).toBe("SAVE_WITH_REASONS");
    expect(checkAction(result("APPROVAL_REQUIRED", []))).toBe("SEND_FOR_APPROVAL");
    expect(checkAction(result("BLOCK", [block, warn]))).toBe("CANNOT_SAVE");
  });

  it("sorts most severe first and finds what needs a reason", () => {
    const r = result("BLOCK", [info, warn, block]);
    expect(sortCheckItems(r.items).map((i) => i.ruleCode)).toEqual(["REST_BETWEEN_SHIFTS", "OVERLAP", "RECENCY"]);
    expect(itemsNeedingReason(r).map((i) => i.ruleCode)).toEqual(["OVERLAP"]);
    expect(blockingItems(r).map((i) => i.ruleCode)).toEqual(["REST_BETWEEN_SHIFTS"]);
  });

  it("requires a reason code for every warning", () => {
    const r = result("WARN", [warn]);
    expect(reasonsComplete(r, [])).toBe(false);
    expect(reasonsComplete(r, [{ ruleCode: "OVERLAP", reasonCode: " " }])).toBe(false);
    expect(reasonsComplete(r, [{ ruleCode: "OVERLAP", reasonCode: "AOG" }])).toBe(true);
  });
});

describe("data freshness", () => {
  const now = new Date("2026-11-17T12:00:00Z");
  it("turns stale after 24 hours", () => {
    expect(freshnessOf("2026-11-17T06:00:00Z", now)).toBe("FRESH");
    expect(freshnessOf("2026-11-16T11:59:00Z", now)).toBe("STALE");
    expect(freshnessOf(null, now)).toBe("UNKNOWN");
  });
});

describe("sections", () => {
  it("has unique slugs and finds a section", () => {
    const slugs = [...ROSTER_SETTINGS_SECTIONS, ...ROSTER_REPORT_SECTIONS].map((s) => s.slug);
    expect(new Set(ROSTER_SETTINGS_SECTIONS.map((s) => s.slug)).size).toBe(ROSTER_SETTINGS_SECTIONS.length);
    expect(slugs).toContain("audit");
    expect(findSection(ROSTER_SETTINGS_SECTIONS, "rules")?.prototype).toEqual(["30"]);
    expect(findSection(ROSTER_SETTINGS_SECTIONS, "nope")).toBeUndefined();
  });
});
