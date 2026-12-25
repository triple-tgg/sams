import { describe, expect, it, vi } from "vitest";
import * as XLSX from "xlsx";

const post = vi.hoisted(() => vi.fn());
vi.mock("@/lib/axios.config", () => ({ default: { post, get: vi.fn() } }));

import {
  amelSheets,
  checkAmelsAgainstSaved,
  findCombination,
  importAmels,
  parseAmelsFile,
  type AmelImportLookups,
} from "./amelImport";
import type { AircraftEngineCombination } from "@/lib/api/master/aircraft-engine/aircraftEngine.types";

const combo = (id: number, familyCode: string, series: string, engineCode: string, validTo: string | null = null) =>
  ({ id, familyCode, series, engineCode, validTo, displayLabel: "" }) as unknown as AircraftEngineCombination;

const lookups: AmelImportLookups = {
  staff: [
    { id: 452, employeeId: "0012", name: "Alice Able", fullNameEn: "Alice Able" },
    { id: 453, employeeId: "0013", name: "Bob Baker", fullNameEn: "Bob Baker" },
  ],
  combinations: [
    combo(52, "A220", "100", "PW1500G"),
    combo(54, "A300 B4", "600R", "GE-CF6"),
    combo(55, "A300 B4", "600R", "PW4000"),
    combo(90, "A318", "", "CFM56", "2026-01-01T00:00:00Z"), // superseded
    combo(91, "A318", "", "CFM56"),
  ],
  // As on staging: /master/staffAircraftLicensTypes/listdata
  licenceTypes: [
    { id: 1, code: "AMEL", name: "License (AMEL)" },
    { id: 2, code: "CERTIFICATE", name: "License (Certificate)" },
  ],
};

/** The layout of /migration/amels-template: title, model row (merged), header + engine row, staff rows */
const amelSheetRows = (staffRows: unknown[][]) => {
  const fixed = ["No.", "Status", "ID", "SAMS Staffs Name", "Position", "Staff Categories", "Station", "Expired"];
  return [
    ["SAMS AMEL CERTIFYING STAFFS"],
    ["ENGINE", null, null, null, null, null, null, null, "A220-100", "A300 B4-600R", null, "A318", "B999"],
    [...fixed, "PW1500G", "GE-CF6", "PW4000", "CFM56", "XX1"],
    ...staffRows,
  ];
};

/** A workbook with one sheet of the template layout per entry, in order */
const amelWorkbook = (sheets: Record<string, unknown[][]>): ArrayBuffer => {
  const wb = XLSX.utils.book_new();
  for (const [name, staffRows] of Object.entries(sheets)) {
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(amelSheetRows(staffRows)), name);
  }
  return XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
};

const amelBook = (staffRows: unknown[][]): ArrayBuffer => amelWorkbook({ "License (AMEL)": staffRows });

const staffRow = (id: string, cells: unknown[]) => [1, "Active", id, "Name in file", "", "CS", "BKK", null, ...cells];

describe("findCombination", () => {
  it("matches model + engine, ignoring case, spaces and dashes", () => {
    expect(findCombination("a300 b4-600r", "ge cf6", lookups.combinations)).toMatchObject({ id: 54 });
  });
  it("prefers the current combination over a superseded one", () => {
    expect(findCombination("A318", "CFM56", lookups.combinations)).toMatchObject({ id: 91 });
  });
  it("returns null when nothing matches", () => {
    expect(findCombination("A220-100", "CFM56", lookups.combinations)).toBeNull();
  });
});


describe("parseAmelsFile", () => {
  it("gives one AMEL row per filled cell, whatever the cell says, with the model carried across merged columns", () => {
    const preview = parseAmelsFile(amelBook([staffRow("0012", ["B1.1", null, "x", "✓"])]), lookups);
    expect(preview.errorCount).toBe(0);
    expect(preview.rows.map((r) => r.payload)).toEqual([
      { staffId: 452, aircraftEngineId: 52, staffAircraftLicensTypeId: 1 },
      { staffId: 452, aircraftEngineId: 55, staffAircraftLicensTypeId: 1 },
      { staffId: 452, aircraftEngineId: 91, staffAircraftLicensTypeId: 1 },
    ]);
    expect(preview.rows[1].display).toMatchObject({ employeeId: "0012", name: "Alice Able", aircraft: "A300 B4-600R", engine: "PW4000" });
    expect(preview.rows[0].rowNumber).toBe(4);
  });

  it("builds the grid layout from the filled columns and staff rows only", () => {
    const preview = parseAmelsFile(
      amelBook([staffRow("0012", ["B1.1", null, "x"]), staffRow("0013", []), staffRow("9999", [null, null, null, null, "X"])]),
      lookups
    );
    const matrix = preview.matrices?.[0];
    expect(preview.matrices).toHaveLength(1);
    expect(matrix?.label).toBe("License (AMEL)");
    expect(matrix?.groups).toEqual([
      { label: "A220-100", columns: ["s0-col8"] },
      { label: "A300 B4-600R", columns: ["s0-col10"] },
      { label: "B999", columns: ["s0-col12"] },
    ]);
    expect(matrix?.columns.map((c) => c.label)).toEqual(["PW1500G", "PW4000", "XX1"]);
    expect(matrix?.columns[2].error).toMatch(/not in the Aircraft-Engine master/);
    expect(matrix?.staff).toEqual([
      { rowNumber: 4, employeeId: "0012", name: "Alice Able" },
      { rowNumber: 6, employeeId: "9999", name: "Name in file" },
    ]);
    expect(preview.rows.map((r) => r.matrixCell)).toEqual([
      { staff: 0, column: "s0-col8", text: "B1.1" },
      { staff: 0, column: "s0-col10", text: "x" },
      { staff: 1, column: "s0-col12", text: "X" },
    ]);
  });

  it("skips staff rows with no filled aircraft cell", () => {
    const preview = parseAmelsFile(amelBook([staffRow("0012", []), staffRow("0013", ["B2"])]), lookups);
    expect(preview.rows).toHaveLength(1);
    expect(preview.rows[0].payload).toMatchObject({ staffId: 453, staffAircraftLicensTypeId: 1 });
  });

  it("reports an unknown staff and an unknown aircraft", () => {
    const preview = parseAmelsFile(
      amelBook([staffRow("9999", ["B2"]), staffRow("0012", [null, null, null, null, "X"])]),
      lookups
    );
    expect(preview.validCount).toBe(0);
    expect(preview.rows[0].errors).toContain('Staff ID "9999" not found');
    expect(preview.rows[1].errors).toContain("Aircraft B999 (XX1) is not in the Aircraft-Engine master");
  });

  it("reads a file without licence type sheets (older template) from its first sheet as AMEL", () => {
    const preview = parseAmelsFile(amelWorkbook({ Sheet1: [staffRow("0012", ["X"])], Sheet2: [] }), lookups);
    expect(preview.rows.map((r) => r.payload)).toEqual([{ staffId: 452, aircraftEngineId: 52, staffAircraftLicensTypeId: 1 }]);
  });

  it("stops on an older file when the licence type master has no AMEL", () => {
    const noAmel = { ...lookups, licenceTypes: [{ id: 2, code: "CERTIFICATE", name: "License (Certificate)" }] };
    const data = amelWorkbook({ Sheet1: [staffRow("0012", ["X"])] });
    expect(() => parseAmelsFile(data, noAmel)).toThrow(/"AMEL" is not in the Staff Aircraft Licence Type master/);
  });

  it("flags the same staff and aircraft twice", () => {
    const preview = parseAmelsFile(amelBook([staffRow("0012", ["X"]), staffRow("0012", ["B2"])]), lookups);
    expect(preview.rows[1].errors).toContain("Same staff and aircraft as row 4");
  });

  it("asks for the template when the header row is missing", () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["foo", "bar"]]), "Sheet1");
    const data = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
    expect(() => parseAmelsFile(data, lookups)).toThrow(/AMEL Template/);
  });
});

describe("Licence type sheets", () => {
  it("maps sheets to licence types by name or code and leaves other sheets out", () => {
    expect(
      amelSheets(["License (AMEL)", "License (Certificate)", "Notes", "_Lists"], lookups.licenceTypes).map((s) => [s.name, s.type.id])
    ).toEqual([
      ["License (AMEL)", 1],
      ["License (Certificate)", 2],
    ]);
    expect(amelSheets(["certificate", "Sheet1"], lookups.licenceTypes).map((s) => s.type.id)).toEqual([2]);
  });

  it("saves each sheet's cells with that sheet's licence type and gives a grid per sheet", () => {
    const preview = parseAmelsFile(
      amelWorkbook({
        "License (AMEL)": [staffRow("0012", ["X"])],
        "License (Certificate)": [staffRow("0012", ["X", "X"]), staffRow("0013", [null, null, "X"])],
      }),
      lookups
    );
    expect(preview.errorCount).toBe(0);
    expect(preview.rows.map((r) => r.payload)).toEqual([
      { staffId: 452, aircraftEngineId: 52, staffAircraftLicensTypeId: 1 },
      // The same staff and aircraft in two sheets is not a duplicate: one rating per licence type
      { staffId: 452, aircraftEngineId: 52, staffAircraftLicensTypeId: 2 },
      { staffId: 452, aircraftEngineId: 54, staffAircraftLicensTypeId: 2 },
      { staffId: 453, aircraftEngineId: 55, staffAircraftLicensTypeId: 2 },
    ]);
    expect(preview.rows.map((r) => r.display.licenceType)).toEqual([
      "License (AMEL)",
      "License (Certificate)",
      "License (Certificate)",
      "License (Certificate)",
    ]);
    expect(preview.matrices?.map((m) => [m.label, m.columns.map((c) => c.key), m.staff.length])).toEqual([
      ["License (AMEL)", ["s0-col8"], 1],
      ["License (Certificate)", ["s1-col8", "s1-col9", "s1-col10"], 2],
    ]);
    expect(preview.rows[3].matrixCell).toEqual({ staff: 1, column: "s1-col10", text: "X" });
  });

  it("reads an empty Certificate sheet as nothing to import", () => {
    const preview = parseAmelsFile(
      amelWorkbook({ "License (AMEL)": [staffRow("0012", ["X"])], "License (Certificate)": [] }),
      lookups
    );
    expect(preview.rows).toHaveLength(1);
    expect(preview.matrices?.[1].staff).toEqual([]);
  });

  it("names the sheet whose header row is missing", () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(amelSheetRows([])), "License (AMEL)");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["foo"], ["bar"]]), "License (Certificate)");
    const data = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
    expect(() => parseAmelsFile(data, lookups)).toThrow(/sheet "License \(Certificate\)"/);
  });

  it("does not send a Certificate rating already saved as Certificate", () => {
    const preview = parseAmelsFile(amelWorkbook({ "License (Certificate)": [staffRow("0012", [null, "X"])] }), lookups);
    const checked = checkAmelsAgainstSaved(preview, new Map([[452, [{ aircraftEngineId: 54, typeId: 2 }]]]), lookups.licenceTypes);
    expect(checked.rows[0].errors).toEqual(["Already saved on this staff"]);
  });
});

describe("checkAmelsAgainstSaved", () => {
  // A220-100 (52), A300 B4-600R GE-CF6 (54), A318 CFM56 (91)
  const preview = parseAmelsFile(amelBook([staffRow("0012", ["X", "X", null, "X"])]), lookups);

  it("does not send an aircraft already saved as AMEL, and notes one saved only as Certificate", () => {
    const saved = new Map([
      [452, [
        { aircraftEngineId: 52, typeId: 1 },
        { aircraftEngineId: 54, typeId: 2 },
      ]],
    ]);
    const checked = checkAmelsAgainstSaved(preview, saved, lookups.licenceTypes);
    expect(checked.rows[0].payload).toBeNull();
    expect(checked.rows[0].errors).toEqual(["Already saved on this staff"]);
    expect(checked.rows[1].payload).not.toBeNull();
    expect(checked.rows[1].notes).toEqual(["This aircraft is saved on the staff as License (Certificate)"]);
    expect(checked.rows[2].notes).toEqual([]);
    expect(checked.validCount).toBe(2);
    expect(checked.matrices).toBe(preview.matrices);
  });
});

describe("importAmels", () => {
  it("posts the rows and returns the server count", async () => {
    post.mockResolvedValueOnce({ data: { message: "success", responseData: 2, error: "" } });
    const items = [{ staffId: 452, aircraftEngineId: 52, staffAircraftLicensTypeId: 1 }];
    await expect(importAmels(items)).resolves.toBe(2);
    expect(post).toHaveBeenCalledWith("/migration/import-list-staff-amels", items, { timeout: 120000 });
  });
});
