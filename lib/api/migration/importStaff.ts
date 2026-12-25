import axiosConfig from "@/lib/axios.config";
import {
    parseContentDispositionFilename,
    readBlobErrorMessage,
    type TemplateDownload,
} from "@/lib/api/lineMaintenances/aircraftSchedMappingTemplate";
import { getQAStaffList } from "@/lib/api/qa/staff-management";
import { findPositionMapping, mappingOrgIds, mappingRefName, type MappingRef, type PositionMappingOption } from "@/lib/api/master/staff-department-mapping";
import { resolveStaffTitleId, type StaffTitle } from "@/lib/api/master/staff-titles";
import {
    parseAndSplitAircraftLicense,
    type SplitAircraftCombinationItem,
} from "@/lib/utils/aircraftLicenseSplitter";

// ── Request ─────────────────────────────────────────────────────────────────

export interface ImportStaffInfo {
    /** Resolved from the Title (or Title TH) column against the name title master; 0 when not found. */
    titleId: number;
    employeeId: string;
    fullNameTh: string;
    fullNameEn: string;
    joined: string;
    /** Resolved from the Company Position column against Department Mapping; null when not found. */
    staffDepartmentMappingId: number | null;
    /**
     * Organisation ids of the matched Department Mapping (null when none matched). import-staff
     * takes staffJobTitleId too (backend, 2026-12-22; ignored until it is deployed).
     */
    underCLevelId: number | null;
    staffDivisionId: number | null;
    staffDepartmentId: number | null;
    staffDepartmentPositionId: number | null;
    staffDepartmentPositionLevelId: number | null;
    staffJobTitleId: number | null;
    /** Resolved from the Station column against the station master; BKK when blank. */
    stationId: number | null;
    /** Thai ID card number only; the passport has its own columns since 2026-12-25. */
    idCardNo: string;
    passportNumber: string;
    /** From the "passport expiration date" column, as written in the file; null when blank. */
    passportExpirationDate: string | null;
    nationality: string;
    dateOfBirth: string;
    placeOfBirth: string;
    phone: string;
    email: string;
    address: string;
    /** From the AddressEn column (address is the Thai one). */
    addressEn: string;
    /** Resolved from the ID Type column against the national type master. */
    staffNationalTypeId: number | null;
    staffJobGradeId: number | null;
    staffCareerTrackId: number | null;
    staffEmploymentStatusId: number | null;
    /** Resolved from the Staff Category column against the staff types master. */
    staffstypeid: number | null;
    /** From the End Working Date column; left out when blank so an existing end date is kept. */
    endWorkingDate?: string | null;
}

/** Every child sheet repeats the staff identity alongside its own columns. */
interface StaffRef {
    employeeId: string;
    fullNameTh: string;
    fullNameEn: string;
}

export interface ImportAmelLicense extends StaffRef {
    licenseNumber: string;
    categoryId: number;
    issuedDate: string;
    expiryDate: string;
    /** From the "AMEL Endorsement (Limitations)" column: the standard wording when it says true, otherwise null. */
    AmelEndorsementLimitations: string | null;
}

/** Standard endorsement wording printed in the AMEL booklet. */
export const DEFAULT_AMEL_ENDORSEMENT = "Unpressurised Piston Engine Airplanes MTOM not exceeding 5,700 Kgs";

/** "true" (any case) → the standard endorsement; false, blank or any other text → null. */
export function amelEndorsementFromCell(value: string): string | null {
    return value.trim().toLowerCase() === "true" ? DEFAULT_AMEL_ENDORSEMENT : null;
}

export interface ImportAircraftLicense extends StaffRef {
    /** Resolved from the Aircraft License column against the licence master. */
    aircraftLicenseId: number;
    /**
     * From the staffAircraftLicensTypeCode column (code "AMEL" / "CERTIFICATE" or name "License (AMEL)")
     * against /master/staffAircraftLicensTypes; null when blank or unknown.
     */
    staffAircraftLicensTypeId: number | null;
}

export interface ImportPreviousTrainingRecord extends StaffRef {
    courseName: string;
    academyName: string;
    dateFrom: string;
    dateTo: string;
}

export interface ImportTrainingRecord extends StaffRef {
    courseCode: string;
    academyName: string;
    dateFrom: string;
    dateTo: string;
    validUntil: string;
}

export interface ImportWorkExperience extends StaffRef {
    company: string;
    jobTitle: string;
    dateFrom: string;
    dateTo: string;
    notes: string;
}

export interface ImportEducation extends StaffRef {
    degree: string;
    institution: string;
    fieldOfStudy: string;
    startYear: string;
    endYear: string;
}

export interface ImportStaffRequest {
    staffInfo: ImportStaffInfo[];
    amelLicense: ImportAmelLicense[];
    aircraftLicense: ImportAircraftLicense[];
    previousTrainingRecords: ImportPreviousTrainingRecord[];
    trainingRecords: ImportTrainingRecord[];
    workExperience: ImportWorkExperience[];
    education: ImportEducation[];
}

// ── Response ────────────────────────────────────────────────────────────────

// ── Parsed spreadsheet input ────────────────────────────────────────────────

export interface ParsedSheetRow {
    rowIndex: number;
    data: Record<string, string>;
}

export interface ParsedSheetInput {
    name: string;
    headers: string[];
    rows: ParsedSheetRow[];
}

export interface MasterOption {
    id: number;
    code?: string | null;
    name: string;
}

/** Name → id, for the columns the sheet holds as text but the API wants as an id. */
export interface ImportStaffLookups {
    /** Department Mapping rows, for the Company Position column. */
    positions: PositionMappingOption[];
    nationalTypes?: MasterOption[];
    jobGrades?: MasterOption[];
    careerTracks?: MasterOption[];
    employmentStatuses?: MasterOption[];
    /** Staff types (Staff Category column); matched by code, as the master has no names. */
    staffTypes?: MasterOption[];
    stations?: Array<{ id: number; code?: string | null; name: string }>;
    aircraftLicenses?: Array<{ id: number; code?: string | null; name: string }>;
    aircraftCombinations?: Array<any>;
    aircraftRowMappings?: Record<number, SplitAircraftCombinationItem[]>;
    /** Staff aircraft licence types (AMEL, CERTIFICATE), for the staffAircraftLicensTypeCode column. */
    aircraftLicenceTypes?: MasterOption[];
    amelCategories?: Array<{ id: number; code?: string | null; name: string }>;
    courses?: Array<{ id?: number; courseCode: string; courseName: string }>;
    /** Name title master, for the Title / Title TH columns. */
    titles?: StaffTitle[];
}

/** Station used when a Staff Info row has no Station value (or the sheet has no Station column). */
export const DEFAULT_IMPORT_STATION = "BKK";

// ── Header and sheet matching ───────────────────────────────────────────────

/**
 * Reduce a header or sheet name to letters and digits.
 *
 * The real workbook carries trailing spaces ("Joined ", "Valid Until ") and
 * punctuation that varies between revisions ("Academy / Venue/By"), so exact
 * string matching on headers is too brittle to rely on.
 */
export function normalizeKey(value: string): string {
    return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/** Read the first column present out of a row, by normalized header name. */
export function pickColumn(
    row: Record<string, string>,
    normalizedByHeader: Map<string, string>,
    candidates: string[]
): string {
    for (const candidate of candidates) {
        const header = normalizedByHeader.get(candidate);
        if (header === undefined) continue;
        const value = row[header];
        if (value !== undefined && value !== null && String(value).trim() !== "") {
            return String(value).trim();
        }
    }
    return "";
}

export function indexHeaders(headers: string[]): Map<string, string> {
    const map = new Map<string, string>();
    for (const header of headers) {
        const key = normalizeKey(header);
        if (!map.has(key)) map.set(key, header);
    }
    return map;
}

/** Sheet name → the payload section it feeds. */
const SHEET_SECTIONS: Record<string, keyof ImportStaffRequest> = {
    staffinfo: "staffInfo",
    staff: "staffInfo",
    amellicense: "amelLicense",
    amel: "amelLicense",
    aircraftlicense: "aircraftLicense",
    // The template splits Aircraft License by licence type; mergeAircraftLicenseSheets joins them
    aircraftlicenseamel: "aircraftLicense",
    aircraftlicensecertificate: "aircraftLicense",
    previoustrainingrecords: "previousTrainingRecords",
    previoustraining: "previousTrainingRecords",
    trainingrecords: "trainingRecords",
    training: "trainingRecords",
    workexperience: "workExperience",
    education: "education",
};

/** SheetJS's name for a column with no header: "__EMPTY", "__EMPTY_1", … */
export function isBlankHeaderColumn(header: string): boolean {
    return /^__EMPTY(_\d+)?$/.test(header);
}

/** Template sheets named "_…" (e.g. "_PositionMaster") hold master data for dropdowns; they are never imported. */
export function isMasterDataSheet(sheetName: string): boolean {
    return sheetName.trim().startsWith("_");
}

export function sectionForSheet(sheetName: string): keyof ImportStaffRequest | null {
    if (isMasterDataSheet(sheetName)) return null;
    return SHEET_SECTIONS[normalizeKey(sheetName)] ?? null;
}

// ── Aircraft License sheets ─────────────────────────────────────────────────

/** Licence type column of the Aircraft License sheets (code or name of /master/staffAircraftLicensTypes). */
export const AIRCRAFT_LICENCE_TYPE_COLUMNS = ["staffaircraftlicenstypecode", "staffaircraftlicenstype", "licencetype", "licensetype"];
/** Header of the licence type column in the merged sheet; the template's own header is staffAircraftLicensTypeCode */
export const AIRCRAFT_LICENCE_TYPE_HEADER = "Licence Type";
export const MERGED_AIRCRAFT_LICENSE_SHEET = "Aircraft License";

/** "Aircraft License (AMEL)" → "AMEL", "Aircraft License (Certificate)" → "CERTIFICATE"; null without a suffix. */
export function licenceTypeCodeFromSheetName(sheetName: string): string | null {
    const m = sheetName.match(/\(([^)]+)\)\s*$/);
    return m ? m[1].trim().toUpperCase() : null;
}

/**
 * The template has one Aircraft License sheet per licence type ("Aircraft License (AMEL)",
 * "Aircraft License (Certificate)"). They are shown and sent as one "Aircraft License" sheet with a
 * "Licence Type" column (staffAircraftLicensTypeCode in the template); a blank type is filled from the sheet the row came from. Rows are
 * numbered again from 1. Other sheets are left as they are, in place.
 */
export function mergeAircraftLicenseSheets<T extends ParsedSheetInput>(sheets: T[]): T[] {
    const licenceSheets = sheets.filter((s) => sectionForSheet(s.name) === "aircraftLicense");
    if (licenceSheets.length === 0) return sheets;

    const typeHeaderOf = (s: ParsedSheetInput) =>
        s.headers.find((h) => AIRCRAFT_LICENCE_TYPE_COLUMNS.includes(normalizeKey(h)));
    const headers: string[] = [];
    for (const s of licenceSheets) {
        for (const h of s.headers) {
            if (AIRCRAFT_LICENCE_TYPE_COLUMNS.includes(normalizeKey(h))) continue;
            if (!headers.includes(h)) headers.push(h);
        }
    }
    headers.push(AIRCRAFT_LICENCE_TYPE_HEADER);

    const rows: ParsedSheetRow[] = [];
    for (const s of licenceSheets) {
        const typeHeader = typeHeaderOf(s);
        const fallback = licenceTypeCodeFromSheetName(s.name) ?? "";
        for (const r of s.rows) {
            const data: Record<string, string> = {};
            for (const h of headers) data[h] = h === AIRCRAFT_LICENCE_TYPE_HEADER ? "" : r.data[h] ?? "";
            data[AIRCRAFT_LICENCE_TYPE_HEADER] = (typeHeader ? r.data[typeHeader] ?? "" : "").trim() || fallback;
            rows.push({ ...r, rowIndex: rows.length + 1, data });
        }
    }

    const merged = { ...licenceSheets[0], name: MERGED_AIRCRAFT_LICENSE_SHEET, headers, rows } as T;
    const out: T[] = [];
    for (const s of sheets) {
        if (sectionForSheet(s.name) !== "aircraftLicense") out.push(s);
        else if (s === licenceSheets[0]) out.push(merged);
    }
    return out;
}

// ── Lookups ─────────────────────────────────────────────────────────────────

/** Index master rows by both name and code, so either spelling in the sheet resolves. */
export function buildLookupIndex(
    rows: Array<{ id: number; code?: string | null; name: string }> = []
): Map<string, number> {
    const index = new Map<string, number>();
    for (const row of rows || []) {
        // "[code]-[name]" too, as exported files write it ("B1.1 - Aeroplane Turbine", "B1.2_Aeroplane Piston")
        const codeAndName = row.code ? `${row.code}${row.name}` : "";
        for (const label of [row.name, row.code, String(row.id), codeAndName]) {
            const key = normalizeKey(String(label ?? ""));
            if (!key || index.has(key)) continue;
            index.set(key, row.id);
        }
    }
    return index;
}

// ── Mapping ─────────────────────────────────────────────────────────────────

// Staff Info headers (normalized). The first name is the current template's, the rest are older files'.
export const POSITION_COLUMNS = ["companyposition", "position"];
export const UNIT_COLUMNS = ["underunits", "underunit", "unit"];
export const DIVISION_COLUMNS = ["division"];
export const DEPARTMENT_COLUMNS = ["department"];
export const JOB_TITLE_COLUMNS = ["jobtitle"];
export const LEVEL_COLUMNS = ["level", "positionlevel"];
export const STATION_COLUMNS = ["stationid", "station"];
/** Staff Info columns that hold a default rather than something entered for a person. */
const STAFF_INFO_DEFAULT_COLUMNS = ["nationality", ...STATION_COLUMNS];

/**
 * True for a row nobody filled in: every cell is blank, or on Staff Info only
 * default columns hold a value. The template fills Nationality down to row
 * 10,000, so without this each of those rows would count as a staff member.
 */
export function isTemplateFillerRow(
    row: Record<string, unknown>,
    section: keyof ImportStaffRequest | null
): boolean {
    return Object.entries(row).every(
        ([header, value]) =>
            String(value ?? "").trim() === "" ||
            (section === "staffInfo" && STAFF_INFO_DEFAULT_COLUMNS.includes(normalizeKey(header)))
    );
}

export const ID_TYPE_COLUMNS = ["idtype", "nationaltype"];
export const JOB_GRADE_COLUMNS = ["jobgrade"];
export const CAREER_TRACK_COLUMNS = ["careertrack"];
export const EMPLOYMENT_STATUS_COLUMNS = ["employmentstatus"];
export const STAFF_CATEGORY_COLUMNS = ["staffcategory", "stafftype"];
export const END_WORKING_DATE_COLUMNS = ["endworkingdate", "enddate"];

/**
 * Match a cell to a master row by code or name, ignoring case and outer spaces only.
 * Unlike buildLookupIndex this keeps punctuation and never reads the cell as an id: job grade "1.1" is not "11".
 */
export function findMasterOption<T extends MasterOption>(value: string | null | undefined, rows: T[] = []): T | null {
    const wanted = (value ?? "").trim().toLowerCase();
    if (!wanted || wanted === "-") return null;
    return (
        rows.find((r) => r.code?.trim().toLowerCase() === wanted || r.name?.trim().toLowerCase() === wanted) ?? null
    );
}

/**
 * The Department Mapping a Staff Info row belongs to.
 *
 * Job Title + Level pick it, the same rule as the template's Position formula. Unit, Division and Department
 * must agree when filled in: only the mapping id is sent, so a disagreement would move the person silently.
 * The Position text is read only when the row has neither Job Title nor Level (older files).
 */
export function resolveStaffPosition(
    data: Record<string, string>,
    headers: Map<string, string>,
    options: PositionMappingOption[]
): PositionMappingOption | null {
    const clean = (v?: string | null) => (v ?? "").trim().replace(/\s+/g, " ").toLowerCase();
    const read = (columns: string[]) => {
        const text = clean(pickColumn(data, headers, columns));
        return text === "-" ? "" : text;
    };
    const jobTitle = read(JOB_TITLE_COLUMNS);
    const level = read(LEVEL_COLUMNS);
    if (!jobTitle && !level) return findPositionMapping(pickColumn(data, headers, POSITION_COLUMNS), options);
    if (!jobTitle || !level) return null;

    const unit = read(UNIT_COLUMNS);
    const division = read(DIVISION_COLUMNS);
    const department = read(DEPARTMENT_COLUMNS);
    const is = (ref: MappingRef | null | undefined, text: string) =>
        clean(ref?.name) === text || clean(ref?.code) === text;
    const found = options.filter(
        ({ mapping: m }) =>
            is(m.staffJobTitleObj, jobTitle) &&
            is(m.staffDepartmentPositionLevelObj, level) &&
            (!unit || is(m.staffUnitObj, unit)) &&
            (!division || is(m.staffDivisionObj, division)) &&
            (!department || is(m.staffDepartmentObj, department))
    );
    return found.length === 1 ? found[0] : null;
}

/**
 * Why resolveStaffPosition finds nothing for a row, in words that say what to fix. Null when it does find one.
 * An empty master list means it has not loaded, so nothing is reported as missing from it.
 */
export function describePositionProblem(
    data: Record<string, string>,
    headers: Map<string, string>,
    options: PositionMappingOption[],
    masters: { jobTitles: MasterOption[]; levels: MasterOption[] }
): string | null {
    if (resolveStaffPosition(data, headers, options)) return null;

    const read = (columns: string[]) => {
        const text = pickColumn(data, headers, columns).replace(/\s+/g, " ");
        return text === "-" ? "" : text;
    };
    const jobTitle = read(JOB_TITLE_COLUMNS);
    const level = read(LEVEL_COLUMNS);
    if (!jobTitle && !level) {
        const position = read(POSITION_COLUMNS);
        return position
            ? `Position "${position}" does not match one position in the Organization Chart. Select Job Title and Level.`
            : "Job Title and Level are blank.";
    }
    if (!jobTitle) return `Job Title is blank (Level "${level}").`;
    if (!level) return `Level is blank (Job Title "${jobTitle}").`;

    const pair = `${jobTitle} + ${level}`;
    const is = (ref: MappingRef | null | undefined, text: string) =>
        [ref?.name, ref?.code].some((v) => v?.trim().replace(/\s+/g, " ").toLowerCase() === text.toLowerCase());
    const sameTitle = options.filter((o) => is(o.mapping.staffJobTitleObj, jobTitle));
    const samePair = sameTitle.filter((o) => is(o.mapping.staffDepartmentPositionLevelObj, level));

    if (samePair.length > 0) {
        const places = samePair.map(({ mapping: m }) =>
            [m.staffUnitObj, m.staffDivisionObj, m.staffDepartmentObj].map(mappingRefName).filter(Boolean).join(" / ")
        );
        const where = Array.from(new Set(places.filter(Boolean))).join(" or ");
        return `${pair}: Under Units, Division and Department do not match one position in the Organization Chart${where ? ` (set up under ${where})` : ""}.`;
    }
    if (masters.jobTitles.length > 0 && !masters.jobTitles.some((r) => is({ ...r, code: r.code ?? null }, jobTitle))) {
        return `${pair}: Job Title is not in the master list.`;
    }
    if (masters.levels.length > 0 && !masters.levels.some((r) => is({ ...r, code: r.code ?? null }, level))) {
        return `${pair}: Level is not in the master list.`;
    }
    if (sameTitle.length > 0) {
        const levels = Array.from(
            new Set(sameTitle.map((o) => mappingRefName(o.mapping.staffDepartmentPositionLevelObj)).filter(Boolean))
        ).join(", ");
        return `${pair}: this Level is not in the Organization Chart for this Job Title${levels ? ` (only ${levels})` : ""}.`;
    }
    return `${pair}: this Job Title is not in the Organization Chart.`;
}

const EMPTY_PAYLOAD = (): ImportStaffRequest => ({
    staffInfo: [],
    amelLicense: [],
    aircraftLicense: [],
    previousTrainingRecords: [],
    trainingRecords: [],
    workExperience: [],
    education: [],
});

/** Where one payload entry came from in the workbook. */
export interface ImportSourceRow {
    sheetName: string;
    rowIndex: number;
}

export type ImportPayloadSources = { [K in keyof ImportStaffRequest]: ImportSourceRow[] };

export interface ImportStaffPayloadResult {
    payload: ImportStaffRequest;
    /** Values the sheet carried that could not be matched to master data. */
    warnings: string[];
    /**
     * The sheet row behind each payload entry, index for index. Blank rows are
     * dropped and an aircraft row can split into several entries, so a payload
     * position is not a sheet row number; this is how to translate back.
     */
    sources: ImportPayloadSources;
}

/**
 * Turn the parsed workbook into the import-staff request body.
 *
 * Dates are passed through as the modal formatted them (DD/MM/YYYY) because
 * every date field on this endpoint is a string. Rows where every mapped
 * column is blank are dropped, so the blank row the preview lets you add does
 * not reach the API.
 */
export function buildImportStaffPayload(
    sheets: ParsedSheetInput[],
    lookups: ImportStaffLookups
): ImportStaffPayloadResult {
    const payload = EMPTY_PAYLOAD();
    const warnings: string[] = [];
    const sources: ImportPayloadSources = {
        staffInfo: [],
        amelLicense: [],
        aircraftLicense: [],
        previousTrainingRecords: [],
        trainingRecords: [],
        workExperience: [],
        education: [],
    };

    const stationIndex = buildLookupIndex(lookups.stations ?? []);
    const licenceIndex = buildLookupIndex(lookups.aircraftLicenses ?? []);
    const licenceTypeIndex = buildLookupIndex(lookups.aircraftLicenceTypes ?? []);
    const categoryIndex = buildLookupIndex(lookups.amelCategories ?? []);
    const courseIndex = new Map<string, string>();
    if (lookups.courses) {
        for (const c of lookups.courses) {
            for (const label of [
                c.courseCode,
                c.courseName,
                `${c.courseCode} - ${c.courseName}`,
                `${c.courseCode} — ${c.courseName}`,
                `${c.courseCode} ${c.courseName}`,
                String(c.id),
            ]) {
                const key = normalizeKey(String(label ?? ""));
                if (!key || courseIndex.has(key)) continue;
                courseIndex.set(key, c.courseCode);
            }
        }
    }

    /** True when the row carries nothing of its own beyond the staff identity. */
    const isEmptyRecord = (record: object, skip: string[] = []) =>
        Object.entries(record).every(
            ([key, value]) => skip.includes(key) || value === "" || value === 0 || value === null
        );

    for (const sheet of sheets) {
        const section = sectionForSheet(sheet.name);
        if (!section) continue;

        const headers = indexHeaders(sheet.headers);
        const get = (row: Record<string, string>, candidates: string[]) =>
            pickColumn(row, headers, candidates);

        for (const { rowIndex, data } of sheet.rows) {
            const add = <K extends keyof ImportStaffRequest>(key: K, entry: ImportStaffRequest[K][number]) => {
                (payload[key] as Array<ImportStaffRequest[K][number]>).push(entry);
                sources[key].push({ sheetName: sheet.name, rowIndex });
            };
            const ref: StaffRef = {
                employeeId: get(data, ["employeeid"]),
                fullNameTh: get(data, ["fullnamethai", "fullnameth"]),
                fullNameEn: get(data, ["fullnameenglish", "fullnameen"]),
            };

            if (section === "staffInfo") {
                const positionName = get(data, POSITION_COLUMNS);
                const positionMapping = resolveStaffPosition(data, headers, lookups.positions);
                const staffDepartmentMappingId = positionMapping?.id ?? null;
                if (positionName && staffDepartmentMappingId === null) {
                    warnings.push(`${sheet.name} row ${rowIndex}: position "${positionName}" does not match one Department Mapping`);
                }

                /** Optional master column: null when blank, null plus a warning when unknown. */
                const masterId = (columns: string[], rows: MasterOption[] | undefined, label: string) => {
                    const text = get(data, columns);
                    const id = findMasterOption(text, rows)?.id ?? null;
                    if (text && text !== "-" && id === null) {
                        warnings.push(`${sheet.name} row ${rowIndex}: ${label} "${text}" is not in the ${label} master`);
                    }
                    return id;
                };

                const stationName = get(data, STATION_COLUMNS) || DEFAULT_IMPORT_STATION;
                const stationId = stationIndex.get(normalizeKey(stationName)) ?? null;
                if (stationId === null && lookups.stations) {
                    warnings.push(`${sheet.name} row ${rowIndex}: station "${stationName}" is not in the station master`);
                }

                // Title: English column first, then the Thai one ("Mr." / "นาย" both resolve to the same id)
                const titleText = get(data, ["title", "titleen"]) || get(data, ["titleth", "titlethai"]);
                const titleId = resolveStaffTitleId(titleText, lookups.titles ?? []);
                if (titleText && !titleId && lookups.titles) {
                    warnings.push(`${sheet.name} row ${rowIndex}: title "${titleText}" is not in the title master`);
                }

                const entry: ImportStaffInfo = {
                    ...ref,
                    titleId,
                    joined: get(data, ["joined", "joineddate"]),
                    staffDepartmentMappingId,
                    ...mappingOrgIds(positionMapping?.mapping),
                    stationId,
                    // "Thai ID" in the current template; older files used "Thai ID / Passport No."
                    idCardNo: get(data, ["thaiid", "thaiidcardno", "idcardno", "thaiidpassportno"]),
                    passportNumber: get(data, ["passportno", "passportnumber"]),
                    passportExpirationDate:
                        get(data, ["passportexpirationdate", "passportexpirydate", "passportexpiry"]) || null,
                    nationality: get(data, ["nationality"]),
                    dateOfBirth: get(data, ["dateofbirth", "dob"]),
                    placeOfBirth: get(data, ["placeofbirth"]),
                    phone: get(data, ["phone"]),
                    email: get(data, ["email"]),
                    address: get(data, ["address", "addressth", "addressthai"]),
                    addressEn: get(data, ["addressen", "addressenglish"]),
                    staffNationalTypeId: masterId(ID_TYPE_COLUMNS, lookups.nationalTypes, "ID type"),
                    staffJobGradeId: masterId(JOB_GRADE_COLUMNS, lookups.jobGrades, "job grade"),
                    staffCareerTrackId: masterId(CAREER_TRACK_COLUMNS, lookups.careerTracks, "career track"),
                    staffEmploymentStatusId: masterId(EMPLOYMENT_STATUS_COLUMNS, lookups.employmentStatuses, "employment status"),
                    staffstypeid: masterId(STAFF_CATEGORY_COLUMNS, lookups.staffTypes, "staff category"),
                };
                const endWorkingDate = get(data, END_WORKING_DATE_COLUMNS);
                if (endWorkingDate) entry.endWorkingDate = endWorkingDate;
                // stationId always has the BKK default, so it says nothing about whether the row is blank.
                if (!isEmptyRecord(entry, ["stationId"])) add("staffInfo", entry);
                continue;
            }

            if (section === "amelLicense") {
                const categoryName = get(data, ["category"]);
                let categoryId = 0;
                if (categoryName) {
                    const matched = categoryIndex.get(normalizeKey(categoryName));
                    if (matched) {
                        categoryId = matched;
                    } else if (/^\d+$/.test(categoryName) && (lookups.amelCategories ?? []).some(c => c.id === Number(categoryName))) {
                        categoryId = Number(categoryName);
                    } else {
                        warnings.push(`${sheet.name} row ${rowIndex}: category "${categoryName}" is not in the AMEL category master`);
                    }
                }

                const entry: ImportAmelLicense = {
                    ...ref,
                    licenseNumber: get(data, ["amellicensenumber", "licensenumber"]),
                    categoryId,
                    issuedDate: get(data, ["issueddate"]),
                    expiryDate: get(data, ["expirydate"]),
                    AmelEndorsementLimitations: amelEndorsementFromCell(
                        get(data, ["amelendorsementlimitations", "amelendorsement", "endorsementlimitations", "limitations"])
                    ),
                };
                if (!isEmptyRecord(entry, ["employeeId", "fullNameTh", "fullNameEn", "AmelEndorsementLimitations"])) {
                    add("amelLicense", entry);
                }
                continue;
            }

            if (section === "aircraftLicense") {
                const licenceName = get(data, ["aircraftlicense"]);
                if (!licenceName) continue;

                const typeText = get(data, AIRCRAFT_LICENCE_TYPE_COLUMNS);
                const staffAircraftLicensTypeId = typeText ? licenceTypeIndex.get(normalizeKey(typeText)) ?? null : null;
                if (typeText && staffAircraftLicensTypeId === null) {
                    warnings.push(`${sheet.name} row ${rowIndex}: licence type "${typeText}" is not in the aircraft licence type master`);
                }

                // 1. If pre-resolved combinations mapping is provided for this row
                const customMappings = lookups.aircraftRowMappings?.[rowIndex];
                if (customMappings && customMappings.length > 0) {
                    for (const item of customMappings) {
                        if (item.combinationId) {
                            add("aircraftLicense", {
                                ...ref,
                                aircraftLicenseId: item.combinationId,
                                staffAircraftLicensTypeId,
                            });
                        }
                    }
                    continue;
                }

                // 2. If combinations master was provided, split and map
                if (lookups.aircraftCombinations && lookups.aircraftCombinations.length > 0) {
                    const splitItems = parseAndSplitAircraftLicense(licenceName, lookups.aircraftCombinations);
                    if (splitItems.length > 0) {
                        let anyAdded = false;
                        for (const item of splitItems) {
                            if (item.combinationId) {
                                anyAdded = true;
                                add("aircraftLicense", {
                                    ...ref,
                                    aircraftLicenseId: item.combinationId,
                                    staffAircraftLicensTypeId,
                                });
                            }
                        }
                        if (!anyAdded) {
                            warnings.push(`${sheet.name} row ${rowIndex}: aircraft licence "${licenceName}" could not be matched to any combination`);
                        }
                        continue;
                    }
                }

                // 3. Fallback: legacy single lookup match
                const matched = licenceIndex.get(normalizeKey(licenceName));
                if (!matched) {
                    warnings.push(`${sheet.name} row ${rowIndex}: aircraft licence "${licenceName}" is not in the licence master`);
                }
                add("aircraftLicense", { ...ref, aircraftLicenseId: matched ?? 0, staffAircraftLicensTypeId });
                continue;
            }

            if (section === "previousTrainingRecords") {
                const entry: ImportPreviousTrainingRecord = {
                    ...ref,
                    courseName: get(data, ["coursename"]),
                    academyName: get(data, ["academyvenueby", "academy", "academyname"]),
                    dateFrom: get(data, ["datefrom", "date"]),
                    dateTo: get(data, ["dateto"]),
                };
                if (!isEmptyRecord(entry, ["employeeId", "fullNameTh", "fullNameEn"])) {
                    add("previousTrainingRecords", entry);
                }
                continue;
            }

            if (section === "trainingRecords") {
                const rawCourse = get(data, ["coursecode", "trainingcourse", "coursename"]);
                const matchedCode = courseIndex.get(normalizeKey(rawCourse));
                const entry: ImportTrainingRecord = {
                    ...ref,
                    courseCode: matchedCode || rawCourse,
                    academyName: get(data, ["academyvenueby", "academy", "academyname"]),
                    dateFrom: get(data, ["datefrom", "date"]),
                    dateTo: get(data, ["dateto"]),
                    validUntil: get(data, ["validuntil", "validto"]),
                };
                if (!isEmptyRecord(entry, ["employeeId", "fullNameTh", "fullNameEn"])) {
                    add("trainingRecords", entry);
                }
                continue;
            }

            if (section === "workExperience") {
                const entry: ImportWorkExperience = {
                    ...ref,
                    company: get(data, ["employercompany", "company", "employer"]),
                    jobTitle: get(data, ["positiontitle", "jobtitle", "position"]),
                    dateFrom: get(data, ["datefrom", "date"]),
                    dateTo: get(data, ["dateto"]),
                    notes: get(data, ["notes", "note"]),
                };
                if (!isEmptyRecord(entry, ["employeeId", "fullNameTh", "fullNameEn"])) {
                    add("workExperience", entry);
                }
                continue;
            }

            if (section === "education") {
                const entry: ImportEducation = {
                    ...ref,
                    degree: get(data, ["degree"]),
                    institution: get(data, ["institutionuniversitycollege", "institution", "university"]),
                    fieldOfStudy: get(data, ["fieldofstudy"]),
                    startYear: get(data, ["startyear"]),
                    endYear: get(data, ["endyear"]),
                };
                if (!isEmptyRecord(entry, ["employeeId", "fullNameTh", "fullNameEn"])) {
                    add("education", entry);
                }
            }
        }
    }

    return { payload, warnings, sources };
}

/** Row counts per section, for the confirmation line before sending. */
export function countImportStaffPayloadRows(payload: ImportStaffRequest): number {
    return Object.values(payload).reduce((sum, rows) => sum + rows.length, 0);
}

// ── Employee id checks ──────────────────────────────────────────────────────

/**
 * Normalize an employee id for comparison.
 *
 * Ids are compared case-insensitively, and an all-digit id has its leading
 * zeros dropped: Excel turns a text "0068" into the number 68 as soon as
 * someone retypes the cell, and both spellings mean the same person.
 */
export function normalizeEmployeeId(value: string | null | undefined): string {
    const trimmed = (value ?? "").trim().toUpperCase();
    if (!trimmed) return "";
    return /^\d+$/.test(trimmed) ? String(Number(trimmed)) : trimmed;
}

/** Employee ids the Staff Info sheet declares, normalized. */
export function collectStaffInfoEmployeeIds(sheets: ParsedSheetInput[]): Set<string> {
    const ids = new Set<string>();
    for (const sheet of sheets) {
        if (sectionForSheet(sheet.name) !== "staffInfo") continue;
        const headers = new Map<string, string>();
        for (const header of sheet.headers) {
            const key = normalizeKey(header);
            if (!headers.has(key)) headers.set(key, header);
        }
        for (const { data } of sheet.rows) {
            const id = normalizeEmployeeId(pickColumn(data, headers, ["employeeid"]));
            if (id) ids.add(id);
        }
    }
    return ids;
}

/** The names a staff member is known by. */
export interface StaffNameRef {
    fullNameTh: string;
    fullNameEn: string;
}

const NAME_TITLES = [
    "นางสาว", "นาง", "นาย", "ดร.", "ดร",
    "mr.", "mrs.", "ms.", "miss", "mr", "mrs", "ms", "dr.", "dr",
];

/**
 * Normalize a person's name for comparison.
 *
 * Titles and every space are dropped, so "Mr. Decha Prasert-Amporn" and
 * "decha prasert-amporn" compare equal. The sheets and the staff master do not
 * agree on whether a title belongs in the name field, and a spacing difference
 * is never what makes two rows a different person.
 */
export function normalizePersonName(value: string | null | undefined): string {
    let name = (value ?? "").trim().toLowerCase();
    if (!name) return "";
    for (const title of NAME_TITLES) {
        if (name.startsWith(title)) {
            name = name.slice(title.length);
            break;
        }
    }
    return name.replace(/[\s.]/g, "");
}

/** Names declared in the Staff Info sheet, keyed by normalized employee id. */
export function collectStaffInfoNames(sheets: ParsedSheetInput[]): Map<string, StaffNameRef> {
    const byId = new Map<string, StaffNameRef>();
    for (const sheet of sheets) {
        if (sectionForSheet(sheet.name) !== "staffInfo") continue;
        const headers = new Map<string, string>();
        for (const header of sheet.headers) {
            const key = normalizeKey(header);
            if (!headers.has(key)) headers.set(key, header);
        }
        for (const { data } of sheet.rows) {
            const id = normalizeEmployeeId(pickColumn(data, headers, ["employeeid"]));
            if (!id || byId.has(id)) continue;
            byId.set(id, {
                fullNameTh: pickColumn(data, headers, ["fullnamethai", "fullnameth"]),
                fullNameEn: pickColumn(data, headers, ["fullnameenglish", "fullnameen"]),
            });
        }
    }
    return byId;
}

/**
 * Merge the names the workbook declares with the ones already on file.
 *
 * The Staff Info sheet wins: when the workbook carries a staff member, it is
 * the one saying what their name should become.
 */
export function buildStaffNameReference(
    sheets: ParsedSheetInput[],
    systemNames: ReadonlyMap<string, StaffNameRef>
): Map<string, StaffNameRef> {
    const merged = new Map<string, StaffNameRef>(systemNames);
    for (const [id, names] of collectStaffInfoNames(sheets)) {
        merged.set(id, names);
    }
    return merged;
}

export interface NameMismatchIssue {
    sheetName: string;
    section: keyof ImportStaffRequest;
    rowIndex: number;
    employeeId: string;
    column: "fullNameTh" | "fullNameEn";
    value: string;
    expected: string;
}

export interface UnknownEmployeeIdIssue {
    sheetName: string;
    section: keyof ImportStaffRequest;
    rowIndex: number;
    employeeId: string;
}

/** The sheets whose rows must point at a staff member that exists. */
const CHILD_SECTIONS: ReadonlyArray<keyof ImportStaffRequest> = [
    "amelLicense",
    "aircraftLicense",
    "previousTrainingRecords",
    "trainingRecords",
    "workExperience",
    "education",
];

/**
 * Find child-sheet rows whose Employee ID is neither declared in Staff Info
 * nor already in the system.
 *
 * Such a row has nothing to attach to: the import would either fail or, worse,
 * silently drop the record. Rows with no Employee ID at all are left alone —
 * blank rows are handled by the payload mapping, not here.
 */
export function findUnknownEmployeeIds(
    sheets: ParsedSheetInput[],
    knownInSystem: ReadonlySet<string>
): UnknownEmployeeIdIssue[] {
    const declared = collectStaffInfoEmployeeIds(sheets);
    const issues: UnknownEmployeeIdIssue[] = [];

    for (const sheet of sheets) {
        const section = sectionForSheet(sheet.name);
        if (!section || !CHILD_SECTIONS.includes(section)) continue;

        const headers = new Map<string, string>();
        for (const header of sheet.headers) {
            const key = normalizeKey(header);
            if (!headers.has(key)) headers.set(key, header);
        }

        for (const { rowIndex, data } of sheet.rows) {
            const raw = pickColumn(data, headers, ["employeeid"]);
            const id = normalizeEmployeeId(raw);
            if (!id) continue;
            if (declared.has(id) || knownInSystem.has(id)) continue;
            issues.push({ sheetName: sheet.name, section, rowIndex, employeeId: raw });
        }
    }

    return issues;
}

/**
 * Find child-sheet rows whose name columns disagree with the staff the row's
 * Employee ID points at.
 *
 * A disagreement usually means the row was pasted against the wrong person, so
 * it is worth stopping. A blank name is not reported: it carries no claim that
 * could be wrong, and the import identifies staff by Employee ID anyway.
 */
export function findNameMismatches(
    sheets: ParsedSheetInput[],
    reference: ReadonlyMap<string, StaffNameRef>
): NameMismatchIssue[] {
    const issues: NameMismatchIssue[] = [];

    for (const sheet of sheets) {
        const section = sectionForSheet(sheet.name);
        if (!section || !CHILD_SECTIONS.includes(section)) continue;

        const headers = new Map<string, string>();
        for (const header of sheet.headers) {
            const key = normalizeKey(header);
            if (!headers.has(key)) headers.set(key, header);
        }

        for (const { rowIndex, data } of sheet.rows) {
            const rawId = pickColumn(data, headers, ["employeeid"]);
            const id = normalizeEmployeeId(rawId);
            if (!id) continue;

            const expected = reference.get(id);
            if (!expected) continue; // the id itself is already reported as unknown

            const columns = [
                { column: "fullNameTh" as const, keys: ["fullnamethai", "fullnameth"], expect: expected.fullNameTh },
                { column: "fullNameEn" as const, keys: ["fullnameenglish", "fullnameen"], expect: expected.fullNameEn },
            ];

            for (const { column, keys, expect } of columns) {
                const value = pickColumn(data, headers, keys);
                if (!value || !expect) continue;
                if (normalizePersonName(value) === normalizePersonName(expect)) continue;
                issues.push({ sheetName: sheet.name, section, rowIndex, employeeId: rawId, column, value, expected: expect });
            }
        }
    }

    return issues;
}

// ── API ─────────────────────────────────────────────────────────────────────

/** Counts per section, summed over every staff member in the import. */
export interface ImportStaffCounts {
    amelLicense: number;
    aircraftLicense: number;
    previousTraining: number;
    trainingRecords: number;
    workExperience: number;
    education: number;
}

export interface ImportStaffResultStaff {
    employeeId: string;
    staffId: number | null;
    name: string;
    isNewStaff: boolean | null;
    /** This staff member's own counts, when the API sent any. */
    counts: ImportStaffCounts | null;
    isError: boolean;
    error: string;
}

/** The import endpoint's answer, read into one shape whatever form `responseData` takes. */
export interface ImportStaffResult {
    success: boolean;
    message: string;
    staff: ImportStaffResultStaff[];
    newCount: number;
    updatedCount: number;
    failedCount: number;
    /** Null when the API sent no counts at all, so the UI can leave them out rather than show zeros. */
    counts: ImportStaffCounts | null;
    warnings: string[];
    errors: string[];
    rowErrors: ImportValidationRowError[];
}

const COUNT_KEYS: Record<keyof ImportStaffCounts, string[]> = {
    amelLicense: ["amelLicenseCount", "amelLicense", "amelCount"],
    aircraftLicense: ["aircraftLicenseCount", "aircraftLicense", "aircraftCount"],
    previousTraining: ["previousTrainingCount", "previousTrainingRecordCount", "previousTrainingRecords"],
    trainingRecords: ["trainingRecordCount", "trainingRecordsCount", "trainingRecords"],
    workExperience: ["workExperienceCount", "workExperience"],
    education: ["educationCount", "education"],
};

/** A count field may be a number, or the list of rows itself. */
function readCount(o: Record<string, any>, keys: string[]): number | null {
    for (const key of keys) {
        const v = o[key];
        if (typeof v === "number" && Number.isFinite(v)) return v;
        if (Array.isArray(v)) return v.length;
        if (typeof v === "string" && /^\d+$/.test(v.trim())) return Number(v);
    }
    return null;
}

function looksLikeStaff(o: unknown): o is Record<string, any> {
    if (!o || typeof o !== "object" || Array.isArray(o)) return false;
    const r = o as Record<string, any>;
    return r.employeeId !== undefined || r.staffId !== undefined || r.isNewStaff !== undefined;
}

/**
 * Read the import endpoint's body.
 *
 * `responseData` has been a single staff summary and may also be a list of
 * them, or an object wrapping such a list; all three are accepted. A failure
 * is an `error` string, `flagPass: false`, or row errors in `validateList`.
 */
export function parseImportStaffResult(body: unknown): ImportStaffResult {
    const data = (body ?? {}) as Record<string, any>;
    const rd = data.responseData;
    const inner: Record<string, any> = rd && typeof rd === "object" && !Array.isArray(rd) ? rd : {};

    // The staff list may sit under any key of the wrapper; take the first array that holds staff summaries.
    const listKey = Object.keys(inner).find(
        (k) => Array.isArray(inner[k]) && inner[k].some(looksLikeStaff)
    );
    const rawStaff: unknown[] = Array.isArray(rd)
        ? rd
        : listKey
            ? inner[listKey]
            : looksLikeStaff(rd)
                ? [rd]
                : [];
    const staffObjs = rawStaff.filter(looksLikeStaff);
    const isWrapper = !looksLikeStaff(rd) && !Array.isArray(rd);

    const readCounts = (o: Record<string, any>): ImportStaffCounts | null => {
        let out: ImportStaffCounts | null = null;
        for (const key of Object.keys(COUNT_KEYS) as Array<keyof ImportStaffCounts>) {
            const value = readCount(o, COUNT_KEYS[key]);
            if (value === null) continue;
            out = out ?? { amelLicense: 0, aircraftLicense: 0, previousTraining: 0, trainingRecords: 0, workExperience: 0, education: 0 };
            out[key] = value;
        }
        return out;
    };

    const staff: ImportStaffResultStaff[] = staffObjs.map((o) => {
        const error = collectIssues(o.error ?? o.errorMessage).join("; ");
        return {
            employeeId: String(o.employeeId ?? ""),
            staffId: typeof o.staffId === "number" ? o.staffId : o.staffId ? Number(o.staffId) || null : null,
            name: String(o.fullNameEn ?? o.fullNameTh ?? o.name ?? ""),
            isNewStaff: typeof o.isNewStaff === "boolean" ? o.isNewStaff : null,
            counts: readCounts(o),
            // isError is authoritative when the API sends it; otherwise any error text marks a failure
            isError: typeof o.isError === "boolean" ? o.isError : Boolean(error),
            error,
        };
    });

    // Totals: the wrapper's own counts when it has them, else the sum over staff that imported.
    let counts: ImportStaffCounts | null = isWrapper ? readCounts(inner) : null;
    if (!counts) {
        for (const st of staff) {
            if (st.isError || !st.counts) continue;
            counts = counts ?? { amelLicense: 0, aircraftLicense: 0, previousTraining: 0, trainingRecords: 0, workExperience: 0, education: 0 };
            for (const key of Object.keys(st.counts) as Array<keyof ImportStaffCounts>) {
                counts[key] += st.counts[key];
            }
        }
    }

    // Wrapper totals ({ total, succeeded, failed, created, updated }) win over counts derived from staffResults.
    const failedCount = readCount(inner, ["failed", "failedCount"]) ?? staff.filter((s) => s.isError).length;
    const newFromFlags = staff.filter((s) => !s.isError && s.isNewStaff === true).length;
    const updatedFromFlags = staff.filter((s) => !s.isError && s.isNewStaff === false).length;
    const newCount = readCount(inner, ["created", "newStaffCount", "newCount", "createdCount", "inserted", "insertCount"]) ?? newFromFlags;
    const updatedCount = readCount(inner, ["updatedStaffCount", "updatedCount", "updateCount", "updated"]) ?? updatedFromFlags;

    const warnings = Array.from(
        new Set([
            // When responseData is itself the staff summary, its warnings are read per staff below.
            ...(looksLikeStaff(rd) ? [] : collectIssues(inner.warnings)),
            ...collectIssues(data.warnings),
            ...staffObjs.flatMap((o) => {
                const lines = collectIssues(o.warnings);
                return o.employeeId ? lines.map((w) => `Employee ID ${o.employeeId}: ${w}`) : lines;
            }),
        ])
    );
    const errors = Array.from(new Set([...collectIssues(inner.errors), ...collectIssues(data.errors), ...collectIssues(data.error)]));
    const rowErrors = collectRowErrors(inner.validateList ?? data.validateList);
    const flag = inner.flagPass ?? data.flagPass;
    // Staff that failed on their own are reported in the summary; the import only fails outright when none went in.
    const succeeded = readCount(inner, ["succeeded", "succeededCount"]);
    const allStaffFailed = succeeded !== null
        ? succeeded === 0 && failedCount > 0
        : staff.length > 0 && failedCount === staff.length;

    return {
        success: flag !== false && errors.length === 0 && rowErrors.length === 0 && !allStaffFailed,
        message: String(data.message ?? ""),
        staff,
        newCount,
        updatedCount,
        failedCount,
        counts,
        warnings,
        errors,
        rowErrors,
    };
}

/** What the request carried for one staff member, to set the API's counts against. */
export interface SentStaffSummary {
    name: string;
    counts: ImportStaffCounts;
}

/** Rows sent per staff member, keyed by normalized employee id. */
export function summarizePayloadByEmployee(payload: ImportStaffRequest): Map<string, SentStaffSummary> {
    const out = new Map<string, SentStaffSummary>();
    const entry = (employeeId: string) => {
        const id = normalizeEmployeeId(employeeId);
        let e = out.get(id);
        if (!e) {
            e = {
                name: "",
                counts: { amelLicense: 0, aircraftLicense: 0, previousTraining: 0, trainingRecords: 0, workExperience: 0, education: 0 },
            };
            out.set(id, e);
        }
        return e;
    };
    for (const row of payload.staffInfo) {
        const e = entry(row.employeeId);
        e.name = e.name || row.fullNameEn || row.fullNameTh;
    }
    const sections: Array<[keyof ImportStaffRequest, keyof ImportStaffCounts]> = [
        ["amelLicense", "amelLicense"],
        ["aircraftLicense", "aircraftLicense"],
        ["previousTrainingRecords", "previousTraining"],
        ["trainingRecords", "trainingRecords"],
        ["workExperience", "workExperience"],
        ["education", "education"],
    ];
    for (const [section, key] of sections) {
        for (const row of payload[section]) entry(row.employeeId).counts[key]++;
    }
    return out;
}

/**
 * POST /migration/import-staff
 *
 * Resolves with the parsed result, success or not, when the API answered with
 * a body (a 4xx included), so row errors can be placed on the sheet. Throws
 * only when there is nothing to read.
 */
export const importStaff = async (
    body: ImportStaffRequest
): Promise<ImportStaffResult> => {
    try {
        const res = await axiosConfig.post("/migration/import-staff", body);
        return parseImportStaffResult(res.data);
    } catch (error: any) {
        const status = error?.response?.status;
        const data = error?.response?.data;
        if (status >= 400 && status < 500 && data && typeof data === "object") {
            const result = parseImportStaffResult(data);
            if (result.errors.length === 0 && result.rowErrors.length === 0) {
                result.errors.push(result.message || `Import failed (HTTP ${status})`);
            }
            result.success = false;
            return result;
        }
        console.error("Error importing staff:", error);
        throw new Error(
            error?.response?.data?.error ||
                error?.response?.data?.message ||
                "Failed to import staff"
        );
    }
};

// ── Validate ────────────────────────────────────────────────────────────────

/** One row the validate endpoint rejected; `rowId` is the 1-based position in that section of the payload. */
export interface ImportValidationRowError {
    section: keyof ImportStaffRequest;
    rowId: number;
    employeeId: string;
    statusText: string;
}

export interface ImportStaffValidationResult {
    isValid: boolean;
    message: string;
    /** Errors not tied to a row. */
    errors: string[];
    rowErrors: ImportValidationRowError[];
    warnings: string[];
}

const PAYLOAD_SECTIONS: ReadonlyArray<keyof ImportStaffRequest> = [
    "staffInfo",
    "amelLicense",
    "aircraftLicense",
    "previousTrainingRecords",
    "trainingRecords",
    "workExperience",
    "education",
];

/**
 * Read `validateList`: a list of `{ section: [{ rowId, employeeId, statusText }] }`
 * objects (a single object is accepted too).
 */
function collectRowErrors(validateList: unknown): ImportValidationRowError[] {
    const groups = Array.isArray(validateList) ? validateList : validateList ? [validateList] : [];
    const out: ImportValidationRowError[] = [];
    for (const group of groups) {
        if (!group || typeof group !== "object") continue;
        for (const section of PAYLOAD_SECTIONS) {
            const items = (group as Record<string, unknown>)[section];
            if (!Array.isArray(items)) continue;
            for (const item of items) {
                if (!item || typeof item !== "object") continue;
                const o = item as Record<string, unknown>;
                out.push({
                    section,
                    rowId: Number(o.rowId ?? o.rowIndex ?? o.row ?? 0),
                    employeeId: String(o.employeeId ?? ""),
                    statusText: String(o.statusText ?? o.message ?? o.error ?? "Invalid data").trim(),
                });
            }
        }
    }
    return out;
}

/** A server row error placed back on the sheet row it came from. */
export interface ResolvedValidationRowError {
    sheetName: string;
    rowIndex: number;
    employeeId: string;
    statusText: string;
}

/**
 * Translate the endpoint's payload positions into sheet rows.
 *
 * Errors whose position is outside the payload that was sent cannot be placed
 * on a row, so they come back as plain text instead of being dropped.
 */
export function resolveValidationRowErrors(
    rowErrors: ImportValidationRowError[],
    sources: ImportPayloadSources
): { resolved: ResolvedValidationRowError[]; unresolved: string[] } {
    const resolved: ResolvedValidationRowError[] = [];
    const unresolved: string[] = [];
    for (const err of rowErrors) {
        const source = sources[err.section]?.[err.rowId - 1];
        if (source) {
            resolved.push({ ...source, employeeId: err.employeeId, statusText: err.statusText });
        } else {
            const who = err.employeeId ? ` · Employee ID ${err.employeeId}` : "";
            unresolved.push(`${err.section} row ${err.rowId}${who}: ${err.statusText}`);
        }
    }
    return { resolved, unresolved };
}

/** Turn one error/warning entry into a line of text, whether the API sends a string or an object. */
function describeIssue(item: unknown): string {
    if (item === null || item === undefined) return "";
    if (typeof item !== "object") return String(item).trim();

    const o = item as Record<string, unknown>;
    const text = String(o.message ?? o.error ?? o.description ?? o.reason ?? "").trim();
    const where = [
        o.sheet ?? o.sheetName ?? o.section,
        o.row !== undefined ? `row ${o.row}` : o.rowIndex !== undefined ? `row ${o.rowIndex}` : undefined,
        o.employeeId !== undefined ? `Employee ID ${o.employeeId}` : undefined,
        o.field ?? o.column,
    ]
        .filter((part) => part !== undefined && part !== null && String(part).trim() !== "")
        .join(" · ");

    if (text && where) return `${where}: ${text}`;
    return text || where || JSON.stringify(item);
}

/** Flatten a list, or an ASP.NET-style `{ field: [messages] }` map, into lines of text. */
function collectIssues(source: unknown): string[] {
    if (!source) return [];
    if (typeof source === "string") return source.trim() ? [source.trim()] : [];
    if (Array.isArray(source)) return source.map(describeIssue).filter(Boolean);
    if (typeof source === "object") {
        return Object.entries(source as Record<string, unknown>).flatMap(([key, value]) =>
            (Array.isArray(value) ? value : [value])
                .map(describeIssue)
                .filter(Boolean)
                .map((text) => `${key}: ${text}`)
        );
    }
    return [];
}

/**
 * Read the validate endpoint's body into one shape.
 *
 * Errors may sit at the top level or under `responseData`, as strings, as
 * objects, or as a field → messages map; a top-level `error` string counts as
 * an error too. The data passes only when the API says `flagPass: true` and
 * reports no errors: a missing flag is a fail, since Import is gated on it.
 */
export function parseImportStaffValidation(body: unknown): ImportStaffValidationResult {
    const data = (body ?? {}) as Record<string, any>;
    const inner = (data.responseData ?? {}) as Record<string, any>;

    const errors = [
        ...collectIssues(inner.errors),
        ...collectIssues(data.errors),
        ...collectIssues(data.error),
    ];
    const warnings = [...collectIssues(inner.warnings), ...collectIssues(data.warnings)];

    const rowErrors = collectRowErrors(inner.validateList ?? data.validateList);

    const flagPass = (inner.flagPass ?? data.flagPass) === true;
    const isValid = flagPass && errors.length === 0 && rowErrors.length === 0;

    return {
        isValid,
        message: String(data.message ?? data.title ?? ""),
        errors: Array.from(new Set(errors)),
        rowErrors,
        warnings: Array.from(new Set(warnings)),
    };
}

/**
 * POST /migration/import-staff-validate
 *
 * A 4xx carrying a body is a validation answer, not a failure: it is parsed
 * like a 200 so the rows it rejects can be shown. Only a network error or a
 * response with no body throws.
 */
export const validateImportStaff = async (
    body: ImportStaffRequest
): Promise<ImportStaffValidationResult> => {
    try {
        const res = await axiosConfig.post("/migration/import-staff-validate", body);
        return parseImportStaffValidation(res.data);
    } catch (error: any) {
        const status = error?.response?.status;
        const data = error?.response?.data;
        if (status >= 400 && status < 500 && data && typeof data === "object") {
            const result = parseImportStaffValidation(data);
            if (result.errors.length === 0) {
                result.errors.push(result.message || `Validation failed (HTTP ${status})`);
            }
            result.isValid = false;
            return result;
        }
        console.error("Error validating staff import:", error);
        throw new Error(data?.error || data?.message || "Failed to validate staff import");
    }
};

/**
 * Read every staff member already in the system, indexed by employee id.
 *
 * Paged in full: a partial list would flag existing staff as unknown and block
 * a legitimate import. No Employment Status filter, so resigned staff are
 * included: their records can still be imported.
 */
export async function fetchKnownStaffIndex(
    pageSize = 500,
    maxPages = 40
): Promise<Map<string, StaffNameRef>> {
    const byId = new Map<string, StaffNameRef>();

    for (let page = 1; page <= maxPages; page++) {
        const res = await getQAStaffList({
            sortBy: "",
            sortDirection: "",
            name: "",
            employeeId: "",
            positionId: 0,
            departmentId: 0,
            staffstypeId: 0,
            page,
            perPage: pageSize,
        });

        const batch = res.responseData ?? [];
        for (const staff of batch) {
            const id = normalizeEmployeeId(staff.employeeId);
            if (!id || byId.has(id)) continue;
            byId.set(id, {
                fullNameTh: staff.name ?? "",
                fullNameEn: staff.fullNameEn ?? "",
            });
        }

        // Stop on a short page: staff-management/listdata sends `total` as the rows on that page, not the overall count
        if (batch.length < pageSize) break;
    }

    return byId;
}

/** Used when the server's filename isn't readable (Content-Disposition is not CORS-exposed). */
export const STAFFS_TEMPLATE_FILENAME = "Staffs Template.xlsx";

/** GET /migration/staffs-template — the Excel template for staff import. */
export const getStaffsTemplate = async (): Promise<TemplateDownload> => {
    try {
        const response = await axiosConfig.get("/migration/staffs-template", {
            responseType: "blob",
            timeout: 60000, // file download
        });
        return {
            blob: response.data as Blob,
            fileName: parseContentDispositionFilename(
                response.headers?.["content-disposition"],
                STAFFS_TEMPLATE_FILENAME
            ),
        };
    } catch (error: any) {
        console.error("Error downloading staffs template:", error);
        const fromBlob = await readBlobErrorMessage(error?.response?.data);
        throw new Error(
            fromBlob ||
                error?.response?.data?.error ||
                error?.response?.data?.message ||
                "Failed to download the template"
        );
    }
};

/** Used when the server's filename isn't readable. Includes today's local date, e.g. "Staffs Export 2026-11-15.xlsx". */
const staffsExportFilename = () => {
    const d = new Date(); // local date, not UTC
    const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    return `Staffs Export ${ymd}.xlsx`;
};

/** GET /migration/staffs-export — all staff as an Excel file (GET only; POST → 405). */
export const exportStaffs = async (): Promise<TemplateDownload> => {
    try {
        const response = await axiosConfig.get("/migration/staffs-export", { responseType: "blob", timeout: 120000 });
        return {
            blob: response.data as Blob,
            fileName: parseContentDispositionFilename(
                response.headers?.["content-disposition"],
                staffsExportFilename()
            ),
        };
    } catch (error: any) {
        console.error("Error exporting staffs:", error);
        const fromBlob = await readBlobErrorMessage(error?.response?.data);
        throw new Error(
            fromBlob ||
                error?.response?.data?.error ||
                error?.response?.data?.message ||
                "Failed to export staff"
        );
    }
};
