import { describe, expect, it } from "vitest";
import { airlineColor, familyColor, familyOfType, shortRoles, staffingTone, UNKNOWN_FAMILY } from "./colors";
import type { StaffingSummary } from "@/lib/api/roster-platform/flight-roster/types";

const summary = (cs: [number, number], mech: [number, number, number], status: StaffingSummary["status"]): StaffingSummary => ({
  status,
  cs: { required: cs[0], assigned: cs[1] },
  mech: { required: mech[0], assigned: mech[1], csAsMech: mech[2] },
  b1: { required: cs[0], assigned: cs[1] },
  b2: { required: 0, assigned: 0 },
});

describe("familyOfType", () => {
  it("maps common type codes to a family", () => {
    expect(familyOfType("A320")).toBe("A320_FAMILY");
    expect(familyOfType("A21N")).toBe("A320_FAMILY");
    expect(familyOfType("B738")).toBe("B737_FAMILY");
    expect(familyOfType("B38M")).toBe("B737_FAMILY");
    expect(familyOfType("A359")).toBe("A350_FAMILY");
    expect(familyOfType("B789")).toBe("B787_FAMILY");
    expect(familyOfType("ATR72")).toBe("ATR_FAMILY");
    expect(familyOfType("A333")).toBe("A330_FAMILY");
    expect(familyOfType("E190")).toBeNull();
    expect(familyOfType(undefined)).toBeNull();
  });
});

describe("familyColor / airlineColor", () => {
  it("falls back to the unknown colour", () => {
    expect(familyColor("A320_FAMILY").hex).toMatch(/^#/);
    expect(familyColor("NOPE")).toBe(UNKNOWN_FAMILY);
    expect(familyColor(null)).toBe(UNKNOWN_FAMILY);
  });
  it("gives the same airline the same colour", () => {
    expect(airlineColor("XLA")).toBe(airlineColor("XLA"));
    expect(airlineColor("XLA")).toMatch(/^#[0-9a-f]{6}$/);
  });
});

describe("staffingTone / shortRoles", () => {
  it("is orange for one short group and red for both", () => {
    expect(staffingTone("COVERED")).toBe("ok");
    expect(staffingTone("SHORT_CS")).toBe("short");
    expect(staffingTone("SHORT_MECH")).toBe("short");
    expect(staffingTone("SHORT_BOTH")).toBe("short-both");
    expect(staffingTone("NOT_YET_PLANNED")).toBe("not-planned");
  });
  it("counts CS as Mech toward Mech", () => {
    expect(shortRoles(summary([1, 1], [1, 0, 1], "COVERED"))).toEqual([]);
    expect(shortRoles(summary([2, 1], [2, 1, 0], "SHORT_BOTH"))).toEqual(["CS", "MECH"]);
  });
});
