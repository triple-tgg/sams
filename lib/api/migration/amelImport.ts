import { fetchCombinations } from "@/lib/api/master/aircraft-engine/aircraftEngine";
import type { AircraftEngineCombination } from "@/lib/api/master/aircraft-engine/aircraftEngine.types";
import { staffAircraftLicensTypeApi, type CodeNameMasterItem } from "@/lib/api/master/code-name-master";
import { getQAStaffList, getStaffById, type QAStaffItem } from "@/lib/api/qa/staff-management";
import {
  cellText,
  finish,
  normKey,
  postImport,
  readWorkbook,
  sheetRows,
  type Cell,
  type ImportMatrix,
  type ImportPreview,
  type ImportRow,
} from "./hrTimeLeaveImport";

// ──────────────────────────────────────────────────────────────
// Excel import for HR › Staff List › AMEL
//   POST /migration/import-list-staff-amels  [{ staffId, aircraftEngineId, staffAircraftLicensTypeId }]
//
// The file is the one from /migration/amels-template or amels-export ("SAMS AMEL CERTIFYING STAFFS"):
//   row 1  title
//   row 2  aircraft model per column ("A220-100", "A300 B4-600R", "A318"); merged over its engines
//   row 3  "No. | Status | ID | SAMS Staffs Name | Position | Staff Categories | Station | Expired"
//          then the engine per column ("PW1500G")
//   row 4+ one staff per row; a filled cell under an aircraft column = the staff holds that rating
//
// Model + engine resolve to an Aircraft-Engine combination (aircraftEngineId). Any text in the cell
// (X, ✓, B1 …) marks the rating as held.
//
// One sheet per licence type of /master/staffAircraftLicensTypes/listdata, all with the layout above:
// "License (AMEL)" and "License (Certificate)". staffAircraftLicensTypeId is the type of the sheet the
// cell is in. A file without such sheets (older template) is read from its first sheet as AMEL.
// ──────────────────────────────────────────────────────────────

export interface StaffAmelImportItem {
  staffId: number;
  aircraftEngineId: number;
  staffAircraftLicensTypeId: number;
}

/** Staff aircraft licence type (/master/staffAircraftLicensTypes): AMEL or CERTIFICATE */
export type AircraftLicenceType = Pick<CodeNameMasterItem, "id" | "code" | "name">;

export interface AmelImportLookups {
  staff: Pick<QAStaffItem, "id" | "employeeId" | "name" | "fullNameEn">[];
  combinations: AircraftEngineCombination[];
  licenceTypes: AircraftLicenceType[];
}

/** Licence type of a file without licence type sheets */
export const AMEL_LICENCE_TYPE_CODE = "AMEL";

const normHeader = (v: Cell) => String(v ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
/** Model / engine keys: case, spaces and dashes do not matter ("A300 B4-600R" = "a300b4 600r") */
const normCode = (v: Cell) => String(v ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");

const excelRowOf = (row: Cell[], fallback: number): number => {
  const n = (row as unknown as { __rowNum__?: number }).__rowNum__;
  return typeof n === "number" ? n + 1 : fallback;
};

const isCurrent = (c: AircraftEngineCombination, now: number) => !c.validTo || new Date(c.validTo).getTime() > now;

/** Model as written in the sheet header: "A220-100", or the family alone when it has no series */
export const combinationModel = (c: Pick<AircraftEngineCombination, "familyCode" | "series">) =>
  c.series ? `${c.familyCode}-${c.series}` : c.familyCode;

/**
 * Model + engine → combination. A current one (no validTo, or validTo ahead) wins over a superseded one.
 * Null when none matches; "ambiguous" when more than one current combination matches.
 */
export function findCombination(
  model: string,
  engine: string,
  combinations: AircraftEngineCombination[],
  now = Date.now()
): AircraftEngineCombination | null | "ambiguous" {
  const m = normCode(model);
  const e = normCode(engine);
  const matches = combinations.filter((c) => normCode(combinationModel(c)) === m && normCode(c.engineCode) === e);
  const current = matches.filter((c) => isCurrent(c, now));
  const pool = current.length ? current : matches;
  if (pool.length === 0) return null;
  const ids = new Set(pool.map((c) => c.id));
  return ids.size > 1 ? "ambiguous" : pool[0];
}

/** The AMEL licence type of the master; throws when the master has none */
export function amelLicenceType(types: AircraftLicenceType[]): AircraftLicenceType {
  const found = types.find((t) => normKey(t.code) === AMEL_LICENCE_TYPE_CODE);
  if (!found) {
    throw new Error(`Licence type "${AMEL_LICENCE_TYPE_CODE}" is not in the Staff Aircraft Licence Type master.`);
  }
  return found;
}

interface AircraftColumn {
  key: string;
  index: number;
  model: string;
  engine: string;
  combination: AircraftEngineCombination | null;
  error: string | null;
}

/** A sheet of the file and the licence type its ratings are saved with */
export interface AmelSheet {
  name: string;
  type: AircraftLicenceType;
}

/**
 * Sheets to read, each with its licence type. A sheet whose name is a licence type's name
 * ("License (AMEL)", "License (Certificate)") or holds its code ("AMEL", "Certificate") is that type;
 * other sheets are left out. A file with no such sheet (an older template) is read from its first
 * sheet as AMEL.
 */
export function amelSheets(sheetNames: string[], types: AircraftLicenceType[]): AmelSheet[] {
  const names = sheetNames.filter((n) => !n.startsWith("_"));
  const typed: AmelSheet[] = [];
  for (const name of names) {
    const key = normCode(name);
    const type =
      types.find((t) => normCode(t.name) === key) ??
      types.find((t) => normCode(t.code) && key.includes(normCode(t.code)));
    if (type) typed.push({ name, type });
  }
  if (typed.length > 0) return typed;
  return names.length > 0 ? [{ name: names[0], type: amelLicenceType(types) }] : [];
}

type StaffLookup = Map<string, AmelImportLookups["staff"][number] | null>;

function parseAmelSheet(
  rows: Cell[][],
  sheet: AmelSheet,
  sheetIndex: number,
  lookups: AmelImportLookups,
  staffByEmployeeId: StaffLookup,
  now: number
): { rows: ImportRow<StaffAmelImportItem>[]; matrix: ImportMatrix } {
  const where = `sheet "${sheet.name}"`;
  // Header row: the one with an "ID" column and a staff name column
  const headerAt = rows.findIndex((r) => {
    const keys = r.map(normHeader);
    return keys.includes("id") && keys.some((k) => k.includes("name"));
  });
  if (headerAt < 1) {
    throw new Error(
      `The ID / SAMS Staffs Name header row was not found in ${where}. Please use the file from AMEL Template.`
    );
  }
  const header = rows[headerAt];
  const modelRow = rows[headerAt - 1];
  const keys = header.map(normHeader);
  const idAt = keys.indexOf("id");
  const nameAt = keys.findIndex((k) => k.includes("name"));
  const expiredAt = keys.indexOf("expired");
  const firstAircraftAt = Math.max(idAt, nameAt, expiredAt, keys.indexOf("station"), keys.indexOf("staffcategories")) + 1;

  // Aircraft columns; a merged model cell is read only in its first column, so carry it to the right
  const columns: AircraftColumn[] = [];
  let model = "";
  const width = Math.max(header.length, modelRow.length);
  for (let i = firstAircraftAt; i < width; i++) {
    if (cellText(modelRow[i])) model = cellText(modelRow[i]);
    const engine = cellText(header[i]);
    if (!engine) continue;
    let combination: AircraftEngineCombination | null = null;
    let error: string | null = null;
    if (!model) error = `No aircraft model above engine "${engine}"`;
    else {
      const found = findCombination(model, engine, lookups.combinations, now);
      if (found === "ambiguous") error = `Aircraft ${model} (${engine}) matches more than one Aircraft-Engine combination`;
      else if (!found) error = `Aircraft ${model} (${engine}) is not in the Aircraft-Engine master`;
      else combination = found;
    }
    // Keys carry the sheet, so cells of two sheets never collide in the preview
    columns.push({ key: `s${sheetIndex}-col${i}`, index: i, model, engine, combination, error });
  }
  if (columns.length === 0) {
    throw new Error(`${where} has no aircraft columns. Please use the file from AMEL Template.`);
  }

  const out: ImportRow<StaffAmelImportItem>[] = [];
  const seen = new Map<string, number>();
  const matrixStaff: ImportMatrix["staff"] = [];
  const usedColumns = new Set<string>();
  rows.slice(headerAt + 1).forEach((row, i) => {
    const rowNumber = excelRowOf(row, headerAt + 2 + i);
    const filled = columns.filter((c) => cellText(row[c.index]));
    if (filled.length === 0) return;

    const employeeId = cellText(row[idAt]);
    const nameInFile = cellText(row[nameAt]);
    const staff = employeeId ? staffByEmployeeId.get(normKey(employeeId)) : undefined;
    const staffIndex =
      matrixStaff.push({ rowNumber, employeeId, name: staff?.name || staff?.fullNameEn || nameInFile }) - 1;
    const staffError = !employeeId
      ? "ID is required"
      : staff === undefined
        ? `Staff ID "${employeeId}" not found`
        : staff === null
          ? `Staff ID "${employeeId}" matches more than one staff`
          : null;

    for (const col of filled) {
      usedColumns.add(col.key);
      const text = cellText(row[col.index]);
      const errors: string[] = [];
      if (staffError) errors.push(staffError);
      if (col.error) errors.push(col.error);

      if (staff && col.combination) {
        const key = `${staff.id}|${col.combination.id}`;
        const first = seen.get(key);
        if (first) errors.push(`Same staff and aircraft as row ${first}`);
        else seen.set(key, rowNumber);
      }

      out.push({
        rowNumber,
        display: {
          licenceType: sheet.type.name,
          employeeId,
          name: staff?.name || staff?.fullNameEn || nameInFile,
          aircraft: col.combination ? combinationModel(col.combination) : col.model,
          engine: col.combination?.engineCode ?? col.engine,
          cell: text,
        },
        payload:
          errors.length === 0 && staff && col.combination
            ? { staffId: staff.id, aircraftEngineId: col.combination.id, staffAircraftLicensTypeId: sheet.type.id }
            : null,
        errors,
        notes: [],
        matrixCell: { staff: staffIndex, column: col.key, text },
      });
    }
  });

  // The grid preview shows only the aircraft columns the sheet fills (the template has ~150)
  const shown = columns.filter((c) => usedColumns.has(c.key));
  const groups: ImportMatrix["groups"] = [];
  for (const c of shown) {
    const label = c.combination ? combinationModel(c.combination) : c.model || "—";
    const last = groups[groups.length - 1];
    if (last?.label === label) last.columns.push(c.key);
    else groups.push({ label, columns: [c.key] });
  }
  const matrix: ImportMatrix = {
    label: sheet.name,
    groups,
    columns: shown.map((c) => ({
      key: c.key,
      label: c.combination?.engineCode ?? c.engine,
      ...(c.error ? { error: c.error } : {}),
    })),
    staff: matrixStaff,
  };
  return { rows: out, matrix };
}

export function parseAmelsFile(data: ArrayBuffer, lookups: AmelImportLookups): ImportPreview<StaffAmelImportItem> {
  const wb = readWorkbook(data);
  const sheets = amelSheets(wb.SheetNames, lookups.licenceTypes);
  if (sheets.length === 0) throw new Error("The file has no data sheet.");

  const staffByEmployeeId: StaffLookup = new Map();
  for (const s of lookups.staff) {
    const key = normKey(s.employeeId);
    if (!key) continue;
    staffByEmployeeId.set(key, staffByEmployeeId.has(key) ? null : s);
  }

  const now = Date.now();
  const rows: ImportRow<StaffAmelImportItem>[] = [];
  const matrices: ImportMatrix[] = [];
  sheets.forEach((sheet, i) => {
    const sheetData = sheetRows(wb, sheet.name);
    if (!sheetData || sheetData.length === 0) return;
    const parsed = parseAmelSheet(sheetData, sheet, i, lookups, staffByEmployeeId, now);
    rows.push(...parsed.rows);
    matrices.push(parsed.matrix);
  });
  if (matrices.length === 0) throw new Error("The file has no data sheet.");
  return { ...finish(sheets.map((s) => s.name).join(", "), rows), matrices };
}

/** Error on a row already saved on the staff: not sent, and shown apart from real problems */
export const ALREADY_SAVED = "Already saved on this staff";

/** Saved aircraft ratings by staff id: each saved aircraft with its licence type */
export type SavedAmels = Map<number, { aircraftEngineId: number; typeId: number | null }[]>;

/**
 * A rating saved on the staff with the same aircraft and licence type is not sent again. The same
 * aircraft saved only with another type (e.g. License (Certificate)) is still sent, with a note.
 */
export function checkAmelsAgainstSaved(
  preview: ImportPreview<StaffAmelImportItem>,
  saved: SavedAmels,
  licenceTypes: AircraftLicenceType[] = []
): ImportPreview<StaffAmelImportItem> {
  const nameOf = (id: number | null) =>
    id === null ? "no licence type" : licenceTypes.find((t) => t.id === id)?.name || `licence type ${id}`;
  const rows = preview.rows.map((row) => {
    const p = row.payload;
    if (!p) return row;
    const same = (saved.get(p.staffId) ?? []).filter((r) => r.aircraftEngineId === p.aircraftEngineId);
    if (same.length === 0) return row;
    if (same.some((r) => r.typeId === p.staffAircraftLicensTypeId)) {
      return { ...row, payload: null, errors: [...row.errors, ALREADY_SAVED] };
    }
    const others = Array.from(new Set(same.map((r) => nameOf(r.typeId)))).join(", ");
    return { ...row, notes: [...row.notes, `This aircraft is saved on the staff as ${others}`] };
  });
  return { ...finish(preview.sheetName, rows), ...(preview.matrices ? { matrices: preview.matrices } : {}) };
}

// ── Loading ──

async function fetchAllStaff(): Promise<QAStaffItem[]> {
  const all: QAStaffItem[] = [];
  for (let page = 1; page <= 20; page++) {
    const res = await getQAStaffList({
      sortBy: "", sortDirection: "", name: "", employeeId: "", positionId: 0, departmentId: 0, staffstypeId: 0,
      page, perPage: 500,
    });
    const batch = res.responseData ?? [];
    all.push(...batch);
    // Stop on a short page: listdata sends `total` as the rows on that page, not the overall count
    if (batch.length < 500) break;
  }
  return all;
}

/** Every staff (active or not), the Aircraft-Engine combinations and the staff aircraft licence types */
export async function loadAmelImportLookups(): Promise<AmelImportLookups> {
  const [staff, combinations, types] = await Promise.all([
    fetchAllStaff(),
    fetchCombinations(),
    staffAircraftLicensTypeApi.getList(),
  ]);
  return { staff, combinations, licenceTypes: (types.responseData ?? []).filter((t) => !t.isdelete) };
}

/** Saved aircraft ratings of the staff in the file (staff detail, a few at a time) */
export async function fetchSavedAmelsFor(preview: ImportPreview<StaffAmelImportItem>): Promise<SavedAmels> {
  const ids = Array.from(new Set(preview.rows.flatMap((r) => (r.payload ? [r.payload.staffId] : []))));
  const saved: SavedAmels = new Map();
  let next = 0;
  const worker = async () => {
    while (next < ids.length) {
      const id = ids[next++];
      const res = await getStaffById(id);
      const list = res.responseData?.staffAircraftLicenseList ?? [];
      saved.set(
        id,
        list
          .filter((l) => !l.isdelete)
          .map((l) => ({ aircraftEngineId: l.aircraftEngineId, typeId: l.staffAircraftLicensTypeId ?? null }))
      );
    }
  };
  await Promise.all(Array.from({ length: Math.min(8, ids.length) }, worker));
  return saved;
}

/** POST /migration/import-list-staff-amels — returns the count the server reports */
export const importAmels = (items: StaffAmelImportItem[]) =>
  postImport("/migration/import-list-staff-amels", items, "Failed to import AMEL licences");
