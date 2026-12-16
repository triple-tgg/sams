'use client';

import { useState, useRef, useCallback, useEffect, useMemo, Fragment } from 'react';
import * as XLSX from 'xlsx';
import dayjs from 'dayjs';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {
    ContextMenu,
    ContextMenuContent,
    ContextMenuItem,
    ContextMenuTrigger,
} from '@/components/ui/context-menu';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from '@/components/ui/tooltip';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@/components/ui/popover';
import {
    Command,
    CommandEmpty,
    CommandGroup,
    CommandInput,
    CommandItem,
    CommandList,
} from '@/components/ui/command';
import {
    AlertCircle,
    AlertTriangle,
    Check,
    CheckCircle2,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    ChevronsUpDown,
    FileSpreadsheet,
    FileUp,
    Loader2,
    Pencil,
    Plus,
    ShieldCheck,
    Trash2,
    Upload,
    X,
} from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { useQuery } from '@tanstack/react-query';
import {
    importStaff,
    validateImportStaff,
    resolveValidationRowErrors,
    summarizePayloadByEmployee,
    normalizeEmployeeId,
    buildImportStaffPayload,
    fetchKnownStaffIndex,
    buildStaffNameReference,
    findUnknownEmployeeIds,
    findNameMismatches,
    countImportStaffPayloadRows,
    normalizeKey,
    sectionForSheet,
    isMasterDataSheet,
    isBlankHeaderColumn,
    CAREER_TRACK_COLUMNS,
    EMPLOYMENT_STATUS_COLUMNS,
    STAFF_CATEGORY_COLUMNS,
    ID_TYPE_COLUMNS,
    JOB_GRADE_COLUMNS,
    POSITION_COLUMNS,
    STATION_COLUMNS,
    findMasterOption,
    type MasterOption,
    DEFAULT_IMPORT_STATION,
    type ImportStaffRequest,
    type ImportStaffResult,
    type ImportStaffCounts,
    type SentStaffSummary,
    type ImportStaffValidationResult,
    type ImportPayloadSources,
    type ResolvedValidationRowError,
} from '@/lib/api/migration/importStaff';
import { findPositionMapping } from '@/lib/api/master/staff-department-mapping';
import { usePositionMappingOptions } from '@/lib/api/master/staff-department-mapping.hooks';
import { careerTrackApi, employmentStatusApi, jobGradeApi, nationalTypeApi } from '@/lib/api/master/code-name-master';
import { useCodeNameMasterList } from '@/lib/api/master/code-name-master.hooks';
import { useStations } from '@/lib/api/hooks/useStations';
import { useStaffsTypesAll } from '@/lib/api/hooks/useStaffsTypes';
import { useAircraftTypeLicenses } from '@/lib/api/master/aircraft-type-licenses.hooks';
import { useAmelCategories } from '@/lib/api/master/amel-categories.hooks';
import { useStaffTitles } from '@/lib/api/master/staff-titles.hooks';
import { resolveStaffTitleId } from '@/lib/api/master/staff-titles';
import { useCourseList } from '@/lib/api/qa/course.hooks';
import type { CourseData } from '@/lib/api/qa/course';
import { useCombinations } from '@/lib/api/master/aircraft-engine/aircraftEngine.hooks';
import type { AircraftEngineCombination } from '@/lib/api/master/aircraft-engine/aircraftEngine.types';
import { formatAmelCategoryLabel } from '@/lib/api/master/amel-categories';
import {
    parseAndSplitAircraftLicense,
    computeRowAircraftLicenseDisplay,
    type SplitAircraftCombinationItem,
} from '@/lib/utils/aircraftLicenseSplitter';

interface ParsedStaffRow {
    rowIndex: number;
    data: Record<string, string>;
}

interface ParsedSheet {
    name: string;
    headers: string[];
    rows: ParsedStaffRow[];
}

interface StaffExcelImportModalProps {
    isOpen: boolean;
    onClose: () => void;
    onImportSuccess?: () => void;
    initialFile?: File | null;
}

function findMatchingOption(
    val: string | undefined,
    options: Array<{ id: number; name: string; code?: string | null }>
) {
    if (!val || !val.trim()) return null;
    const clean = normalizeKey(val);
    return (
        options.find(
            (opt) =>
                normalizeKey(opt.name) === clean ||
                (opt.code && normalizeKey(opt.code) === clean) ||
                // "[code]-[name]", e.g. "B1.1 - Aeroplane Turbine" (separators are dropped by normalizeKey)
                (opt.code && normalizeKey(`${opt.code}${opt.name}`) === clean) ||
                String(opt.id) === val.trim()
        ) || null
    );
}

function findMatchingCourse(
    val: string | undefined,
    courses: CourseData[]
) {
    if (!val || !val.trim()) return null;
    const clean = normalizeKey(val);
    if (!clean) return null;

    // 1. Exact normalized match
    const exact = courses.find(
        (c) =>
            normalizeKey(c.courseCode) === clean ||
            normalizeKey(c.courseName) === clean ||
            normalizeKey(`${c.courseCode} - ${c.courseName}`) === clean ||
            normalizeKey(`${c.courseCode} — ${c.courseName}`) === clean ||
            normalizeKey(`${c.courseCode} ${c.courseName}`) === clean ||
            String(c.id) === val.trim()
    );
    if (exact) return exact;

    // 2. Partial match if length >= 4
    if (clean.length >= 4) {
        const partial = courses.find((c) => {
            const codeKey = normalizeKey(c.courseCode);
            const nameKey = normalizeKey(c.courseName);
            return (
                codeKey === clean ||
                nameKey === clean ||
                (nameKey.length >= 6 && nameKey.includes(clean)) ||
                (clean.length >= 6 && clean.includes(nameKey))
            );
        });
        if (partial) return partial;
    }

    return null;
}

function isDateColumn(header: string): boolean {
    const h = header.toLowerCase().replace(/[^a-z0-9]/g, '');
    const isDateMatch = (
        h.includes('date') ||
        h.includes('dob') ||
        h.includes('birth') ||
        h.includes('joined') ||
        h.includes('expire') ||
        h.includes('expiry') ||
        h.includes('issued') ||
        h.includes('validfrom') ||
        h.includes('validto') ||
        h.includes('validuntil') ||
        h.includes('valid') ||
        h.includes('periodfrom') ||
        h.includes('periodto')
    );

    if (!isDateMatch) return false;

    if (
        h.includes('number') ||
        h.includes('license') ||
        h.includes('code') ||
        h.includes('phone') ||
        h.includes('cardno')
    ) {
        if (
            !h.includes('date') &&
            !h.includes('dob') &&
            !h.includes('birth') &&
            !h.includes('expire') &&
            !h.includes('expiry') &&
            !h.includes('valid')
        ) {
            return false;
        }
    }

    return true;
}

function isTruncatedColumn(header: string): boolean {
    const h = header.toLowerCase();
    return (
        h.includes('position') ||
        h.includes('title') ||
        h.includes('course') ||
        h.includes('training') ||
        h.includes('category')
    );
}

function isValidDateValue(d: number, m: number, y: number): boolean {
    if (m < 1 || m > 12 || d < 1 || d > 31 || y < 1900 || y > 2100) return false;
    const date = new Date(y, m - 1, d);
    return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
}

function formatExcelDate(value: any, isDateCol: boolean): string {
    if (value === null || value === undefined || value === '') return '';

    if (!isDateCol && !(value instanceof Date)) {
        return String(value);
    }

    if (value instanceof Date) {
        if (isNaN(value.getTime())) return String(value);
        const d = value.getDate();
        const m = value.getMonth() + 1;
        let y = value.getFullYear();
        if (y > 2400) y -= 543;
        return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
    }

    if (typeof value === 'number') {
        if (isDateCol) {
            try {
                const parsed = XLSX.SSF.parse_date_code(value);
                if (parsed && parsed.y && parsed.m && parsed.d) {
                    let y = parsed.y;
                    if (y > 2400) y -= 543;
                    if (isValidDateValue(parsed.d, parsed.m, y)) {
                        return `${String(parsed.d).padStart(2, '0')}/${String(parsed.m).padStart(2, '0')}/${y}`;
                    }
                }
            } catch {
                // fallback
            }
        }
        return String(value);
    }

    const str = String(value).trim();
    if (!str) return '';

    if (str.toLowerCase() === 'never' || str.toLowerCase() === 'never expire' || str.toLowerCase() === 'n/a') {
        return 'Never';
    }

    if (isDateCol && /^\d{4,5}(\.\d+)?$/.test(str)) {
        const num = Number(str);
        try {
            const parsed = XLSX.SSF.parse_date_code(num);
            if (parsed && parsed.y && parsed.m && parsed.d) {
                let y = parsed.y;
                if (y > 2400) y -= 543;
                if (isValidDateValue(parsed.d, parsed.m, y)) {
                    return `${String(parsed.d).padStart(2, '0')}/${String(parsed.m).padStart(2, '0')}/${y}`;
                }
            }
        } catch {
            // fallback
        }
    }

    if (isDateCol) {
        const ymdMatch = str.match(/^(\d{4})[\/\-\.](\d{1,2})[\/\-\.](\d{1,2})/);
        if (ymdMatch) {
            let [, yStr, mStr, dStr] = ymdMatch;
            let y = parseInt(yStr, 10);
            let m = parseInt(mStr, 10);
            let d = parseInt(dStr, 10);
            if (y > 2400) y -= 543;
            if (isValidDateValue(d, m, y)) {
                return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
            }
        }
    }

    if (isDateCol) {
        const dmyMatch = str.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})/);
        if (dmyMatch) {
            let [, dStr, mStr, yStr] = dmyMatch;
            let d = parseInt(dStr, 10);
            let m = parseInt(mStr, 10);
            let y = parseInt(yStr, 10);
            if (y > 2400) y -= 543;

            if (m > 12 && d <= 12) {
                const temp = d;
                d = m;
                m = temp;
            }

            if (isValidDateValue(d, m, y)) {
                return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
            }
        }
    }

    if (isDateCol) {
        const dj = dayjs(str);
        if (dj.isValid()) {
            let y = dj.year();
            if (y > 2400) y -= 543;
            if (y >= 1900 && y <= 2100) {
                return `${dj.format('DD/MM/')}${y}`;
            }
        }
    }

    return str;
}

interface CombinationSearchSelectProps {
    value: number | null;
    onChange: (combinationId: number | null) => void;
    combinations: AircraftEngineCombination[];
    isMatched: boolean;
    disabled?: boolean;
}

function CombinationSearchSelect({
    value,
    onChange,
    combinations,
    isMatched,
    disabled = false,
}: CombinationSearchSelectProps) {
    const [open, setOpen] = useState(false);
    const selectedComb = combinations.find((c) => c.id === value);

    if (disabled) {
        return (
            <div
                className={cn(
                    'w-full h-8 px-2.5 py-1 text-xs rounded-md flex items-center justify-between gap-1.5 select-none border',
                    isMatched
                        ? 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-foreground'
                        : 'bg-red-50/40 dark:bg-red-950/20 border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-300'
                )}
            >
                <span className={cn('truncate', !selectedComb && 'italic font-medium text-red-600 dark:text-red-400')}>
                    {selectedComb ? selectedComb.displayLabel : 'Unmapped'}
                </span>
            </div>
        );
    }

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <button
                    type="button"
                    role="combobox"
                    aria-expanded={open}
                    className={cn(
                        'w-full h-8 px-2.5 py-1 text-xs bg-background border rounded-md focus:outline-none focus:ring-2 font-normal transition-all flex items-center justify-between gap-1.5 text-left cursor-pointer',
                        !isMatched
                            ? 'border-red-400 dark:border-red-500 bg-red-50/20 text-red-700 dark:text-red-300 focus:ring-red-400/40'
                            : 'border-slate-300 dark:border-slate-700 focus:ring-blue-400/40 text-foreground'
                    )}
                >
                    <span className={cn('truncate', !selectedComb && 'text-red-600 dark:text-red-400 font-medium')}>
                        {selectedComb ? selectedComb.displayLabel : '-- Select Master Combination (Required) --'}
                    </span>
                    <ChevronsUpDown className="w-3.5 h-3.5 text-muted-foreground shrink-0 opacity-60" />
                </button>
            </PopoverTrigger>
            <PopoverContent className="p-0 w-[360px] z-[9999]" align="start">
                <Command>
                    <CommandInput
                        placeholder="Search combination (e.g. A320, B737, CFM56)..."
                        className="h-8 text-xs"
                    />
                    <CommandList className="max-h-[260px] overflow-y-auto">
                        <CommandEmpty className="py-3 text-xs text-muted-foreground text-center">
                            No combination found.
                        </CommandEmpty>
                        <CommandGroup>
                            <CommandItem
                                value="-- select master combination clear none --"
                                onSelect={() => {
                                    onChange(null);
                                    setOpen(false);
                                }}
                                className="flex items-center gap-2 text-xs py-1.5 px-2 cursor-pointer text-muted-foreground italic border-b mb-1"
                            >
                                <span className="w-3.5 h-3.5 shrink-0" />
                                <span>-- Select Master Combination --</span>
                            </CommandItem>
                            {combinations.map((comb) => {
                                const isSelected = value === comb.id;
                                return (
                                    <CommandItem
                                        key={comb.id}
                                        value={`${comb.displayLabel} ${comb.familyCode} ${comb.series} ${comb.engineCode}`}
                                        onSelect={() => {
                                            onChange(comb.id);
                                            setOpen(false);
                                        }}
                                        className="flex items-center gap-2 text-xs py-1.5 px-2 cursor-pointer"
                                    >
                                        <Check
                                            className={cn(
                                                'w-3.5 h-3.5 shrink-0',
                                                isSelected ? 'opacity-100 text-blue-600 dark:text-blue-400' : 'opacity-0'
                                            )}
                                        />
                                        <span className={cn('truncate', isSelected && 'font-semibold text-blue-600 dark:text-blue-400')}>
                                            {comb.displayLabel}
                                        </span>
                                    </CommandItem>
                                );
                            })}
                        </CommandGroup>
                    </CommandList>
                </Command>
            </PopoverContent>
        </Popover>
    );
}

export function StaffExcelImportModal({
    isOpen,
    onClose,
    onImportSuccess,
    initialFile,
}: StaffExcelImportModalProps) {
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [fileName, setFileName] = useState<string>('');
    const [sheets, setSheets] = useState<ParsedSheet[]>([]);
    const [activeSheetIndex, setActiveSheetIndex] = useState(0);
    const [isLoading, setIsLoading] = useState(false);
    const [isImporting, setIsImporting] = useState(false);
    const [hasFile, setHasFile] = useState(false);
    const [importResult, setImportResult] = useState<ImportStaffResult | null>(null);
    /** Rows the import request carried per staff member, to compare with what the API says it saved. */
    const [importSent, setImportSent] = useState<Map<string, SentStaffSummary>>(new Map());
    const [mappingWarnings, setMappingWarnings] = useState<string[]>([]);
    const [isValidating, setIsValidating] = useState(false);
    const [validationResult, setValidationResult] = useState<ImportStaffValidationResult | null>(null);
    /**
     * Rows the validate endpoint rejected, placed on their sheet rows. Kept
     * across edits (unlike validationResult) so the user can work through them;
     * a row's entries are dropped once it is edited or deleted.
     */
    const [serverRowErrors, setServerRowErrors] = useState<ResolvedValidationRowError[]>([]);
    /** "sheet:count" keys of row-error banners the user closed; a new count shows the banner again. */
    /** Issue details under the sheet toolbar; collapsed so a long list never pushes the table off screen. */
    const [issuesExpanded, setIssuesExpanded] = useState(false);

    // Master data lookups
    const { options: positionsList } = usePositionMappingOptions();
    const { data: nationalTypesResp } = useCodeNameMasterList(nationalTypeApi);
    const { data: jobGradesResp } = useCodeNameMasterList(jobGradeApi);
    const { data: careerTracksResp } = useCodeNameMasterList(careerTrackApi);
    const { data: employmentStatusesResp } = useCodeNameMasterList(employmentStatusApi);
    const { staffTypes: staffTypesRaw } = useStaffsTypesAll();
    const { data: stationsResp } = useStations();
    const { data: aircraftLicenses } = useAircraftTypeLicenses();
    const { data: combinationsData = [] } = useCombinations();
    const combinationsList = useMemo(() => {
        // Same list as every other screen: no validTo filter. Staging returns every combination with a past
        // validTo (2026-11-15), so filtering on it left this page with no options at all.
        return [...combinationsData]
            .sort((a, b) => {
                const famA = a.familyCode || '';
                const famB = b.familyCode || '';
                const famCompare = famA.localeCompare(famB, undefined, { numeric: true, sensitivity: 'base' });
                if (famCompare !== 0) return famCompare;

                const seriesA = a.series || '';
                const seriesB = b.series || '';
                const seriesCompare = seriesA.localeCompare(seriesB, undefined, { numeric: true, sensitivity: 'base' });
                if (seriesCompare !== 0) return seriesCompare;

                return (a.displayLabel || '').localeCompare(b.displayLabel || '', undefined, { numeric: true, sensitivity: 'base' });
            });
    }, [combinationsData]);
    const { data: amelCategories } = useAmelCategories();
    const { data: staffTitles = [] } = useStaffTitles();
    const { data: coursesResp } = useCourseList();

    // Aircraft License split combinations mapping & expand state
    const [aircraftRowMappings, setAircraftRowMappings] = useState<Record<number, SplitAircraftCombinationItem[]>>({});
    const [aircraftOriginalRawMap, setAircraftOriginalRawMap] = useState<Record<number, string>>({});
    const aircraftOriginalRawMapRef = useRef<Record<number, string>>({});
    aircraftOriginalRawMapRef.current = aircraftOriginalRawMap;
    const sheetsRef = useRef<ParsedSheet[]>([]);
    sheetsRef.current = sheets;
    const editingRowIndexRef = useRef<number | null>(null);
    const aircraftRowMappingsRef = useRef<Record<number, SplitAircraftCombinationItem[]>>({});
    aircraftRowMappingsRef.current = aircraftRowMappings;
    const [expandedAircraftRows, setExpandedAircraftRows] = useState<Set<number>>(new Set());

    const toggleRowExpand = useCallback((rowIndex: number) => {
        setExpandedAircraftRows((prev) => {
            const next = new Set(prev);
            if (next.has(rowIndex)) {
                next.delete(rowIndex);
            } else {
                next.add(rowIndex);
            }
            return next;
        });
    }, []);

    const nationalTypesList = useMemo(
        () => (nationalTypesResp?.responseData ?? []).filter((r) => !r.isdelete),
        [nationalTypesResp]
    );
    const jobGradesList = useMemo(
        () => (jobGradesResp?.responseData ?? []).filter((r) => !r.isdelete),
        [jobGradesResp]
    );
    const careerTracksList = useMemo(
        () => (careerTracksResp?.responseData ?? []).filter((r) => !r.isdelete),
        [careerTracksResp]
    );
    const employmentStatusesList = useMemo(
        () => (employmentStatusesResp?.responseData ?? []).filter((r) => !r.isdelete),
        [employmentStatusesResp]
    );
    // The staff types master has codes only (name is null), so the code doubles as the label.
    const staffTypesList = useMemo<MasterOption[]>(
        () => staffTypesRaw.map((t) => ({ id: t.id, code: t.code, name: t.name || t.code })),
        [staffTypesRaw]
    );

    /** The master list behind an optional Staff Info column (ID Type, Job Grade, Career Track, Employment Status, Staff Category); null for any other column. */
    const optionalMasterFor = useCallback(
        (normalizedHeader: string): { label: string; rows: MasterOption[] } | null => {
            if (ID_TYPE_COLUMNS.includes(normalizedHeader)) return { label: 'ID Type', rows: nationalTypesList };
            if (JOB_GRADE_COLUMNS.includes(normalizedHeader)) return { label: 'Job Grade', rows: jobGradesList };
            if (CAREER_TRACK_COLUMNS.includes(normalizedHeader)) return { label: 'Career Track', rows: careerTracksList };
            if (EMPLOYMENT_STATUS_COLUMNS.includes(normalizedHeader)) return { label: 'Employment Status', rows: employmentStatusesList };
            if (STAFF_CATEGORY_COLUMNS.includes(normalizedHeader)) return { label: 'Staff Category', rows: staffTypesList };
            return null;
        },
        [nationalTypesList, jobGradesList, careerTracksList, employmentStatusesList, staffTypesList]
    );

    /** Staff Info columns on this row that hold a value missing from its master list. Position is required, the others may be blank. */
    const getStaffInfoProblems = useCallback(
        (sheet: ParsedSheet, row: ParsedStaffRow): string[] =>
            sheet.headers.flatMap((header) => {
                const key = normalizeKey(header);
                const value = (row.data[header] ?? '').trim();
                if (POSITION_COLUMNS.includes(key)) return findPositionMapping(value, positionsList) ? [] : ['Position'];
                const master = optionalMasterFor(key);
                if (!master || !value || value === '-') return [];
                return findMasterOption(value, master.rows) ? [] : [master.label];
            }),
        [positionsList, optionalMasterFor]
    );

    const stationsList = useMemo(() => {
        const list = stationsResp?.responseData ?? [];
        return list.filter((s) => !s.isdelete);
    }, [stationsResp]);

    const amelCategoriesList = useMemo(() => {
        const list = amelCategories ?? [];
        return list.filter((c) => !c.isdelete);
    }, [amelCategories]);

    const coursesList = useMemo(() => {
        return coursesResp?.responseData ?? [];
    }, [coursesResp]);

    // Employee ids already in the system. A child sheet may reference a staff
    // member this workbook does not create, and that is legitimate as long as
    // the person exists.
    const { data: knownStaffIndex, isSuccess: employeeIdsLoaded } = useQuery({
        queryKey: ['staff-employee-index'],
        queryFn: () => fetchKnownStaffIndex(),
        enabled: isOpen,
    });

    const knownEmployeeIds = useMemo(
        () => new Set(knownStaffIndex ? knownStaffIndex.keys() : []),
        [knownStaffIndex]
    );

    /**
     * Child-sheet rows pointing at an Employee ID that is neither added in the
     * Staff Info tab nor already in the system. Held back until the system list
     * has loaded, so a slow request cannot flash false errors.
     */
    const unknownEmployeeIssues = useMemo(() => {
        if (!employeeIdsLoaded) return [];
        return findUnknownEmployeeIds(sheets, knownEmployeeIds);
    }, [sheets, knownEmployeeIds, employeeIdsLoaded]);

    /**
     * Child-sheet name cells that disagree with the staff their Employee ID
     * points at, which usually means the row was pasted against the wrong
     * person.
     */
    const nameMismatchIssues = useMemo(() => {
        if (!employeeIdsLoaded || !knownStaffIndex) return [];
        return findNameMismatches(sheets, buildStaffNameReference(sheets, knownStaffIndex));
    }, [sheets, knownStaffIndex, employeeIdsLoaded]);

    /** sheet name -> row -> the name columns flagged on that row. */
    const nameMismatchCells = useMemo(() => {
        const bySheet = new Map<string, Map<number, Set<'fullNameTh' | 'fullNameEn'>>>();
        for (const issue of nameMismatchIssues) {
            const rows = bySheet.get(issue.sheetName) ?? new Map<number, Set<'fullNameTh' | 'fullNameEn'>>();
            const cols = rows.get(issue.rowIndex) ?? new Set<'fullNameTh' | 'fullNameEn'>();
            cols.add(issue.column);
            rows.set(issue.rowIndex, cols);
            bySheet.set(issue.sheetName, rows);
        }
        return bySheet;
    }, [nameMismatchIssues]);

    const unknownEmployeeRowsBySheet = useMemo(() => {
        const bySheet = new Map<string, Set<number>>();
        for (const issue of unknownEmployeeIssues) {
            const rows = bySheet.get(issue.sheetName) ?? new Set<number>();
            rows.add(issue.rowIndex);
            bySheet.set(issue.sheetName, rows);
        }
        return bySheet;
    }, [unknownEmployeeIssues]);

    /** sheet name -> row -> the messages the validate endpoint gave for it. */
    const serverRowErrorsBySheet = useMemo(() => {
        const bySheet = new Map<string, Map<number, string[]>>();
        for (const e of serverRowErrors) {
            const rows = bySheet.get(e.sheetName) ?? new Map<number, string[]>();
            const messages = rows.get(e.rowIndex) ?? [];
            if (!messages.includes(e.statusText)) messages.push(e.statusText);
            rows.set(e.rowIndex, messages);
            bySheet.set(e.sheetName, rows);
        }
        return bySheet;
    }, [serverRowErrors]);

    // Auto-match Training Records: if no Course Code, check Training Course if it matches courseName
    useEffect(() => {
        if (!coursesList.length || !sheets.length) return;

        let hasAnyChanges = false;
        const newSheets = sheets.map((sheet) => {
            const section = sectionForSheet(sheet.name);
            if (section !== 'trainingRecords') return sheet;

            let courseCodeHeader = sheet.headers.find((h) => normalizeKey(h) === 'coursecode');
            const trainingCourseHeader = sheet.headers.find((h) => {
                const nh = normalizeKey(h);
                return nh === 'trainingcourse' || nh === 'coursename';
            });
            const validUntilHeader = sheet.headers.find((h) => {
                const nh = normalizeKey(h);
                return nh === 'validuntil' || nh === 'validto';
            });

            let updatedHeaders = [...sheet.headers];
            let headerAdded = false;
            if (!courseCodeHeader && trainingCourseHeader) {
                courseCodeHeader = 'Course Code';
                const tcIdx = updatedHeaders.indexOf(trainingCourseHeader);
                if (tcIdx >= 0) {
                    updatedHeaders.splice(tcIdx, 0, 'Course Code');
                } else {
                    updatedHeaders.unshift('Course Code');
                }
                headerAdded = true;
            }

            const codeHeader = courseCodeHeader;

            let rowsChanged = false;
            const updatedRows = sheet.rows.map((row) => {
                const currentCode = codeHeader ? row.data[codeHeader]?.trim() ?? '' : '';
                const currentCourseName = trainingCourseHeader ? row.data[trainingCourseHeader]?.trim() ?? '' : '';

                let newCode = currentCode;
                let newCourseName = currentCourseName;

                // Requirement: If no Course Code, check Training Course if it matches courseName
                if (codeHeader) {
                    if (!currentCode && currentCourseName) {
                        const matched = findMatchingCourse(currentCourseName, coursesList);
                        if (matched) {
                            newCode = matched.courseCode;
                            if (!newCourseName) newCourseName = matched.courseName;
                        }
                    } else if (currentCode && trainingCourseHeader && !currentCourseName) {
                        const matched = findMatchingCourse(currentCode, coursesList);
                        if (matched) {
                            newCourseName = matched.courseName;
                        }
                    }
                }

                // Check Valid Until date formatting
                let validUntilChanged = false;
                let newValidUntil = '';
                if (validUntilHeader) {
                    const curValidUntil = row.data[validUntilHeader]?.trim() ?? '';
                    if (curValidUntil && curValidUntil.toLowerCase() !== 'never') {
                        const formatted = formatExcelDate(curValidUntil, true);
                        if (formatted && formatted !== curValidUntil) {
                            validUntilChanged = true;
                            newValidUntil = formatted;
                        }
                    }
                }

                const courseChanged = codeHeader && (newCode !== currentCode || newCourseName !== currentCourseName);
                if (courseChanged || validUntilChanged) {
                    rowsChanged = true;
                    return {
                        ...row,
                        data: {
                            ...row.data,
                            ...(codeHeader ? { [codeHeader]: newCode } : {}),
                            ...(trainingCourseHeader ? { [trainingCourseHeader]: newCourseName } : {}),
                            ...(validUntilChanged && validUntilHeader ? { [validUntilHeader]: newValidUntil } : {}),
                        },
                    };
                }
                return row;
            });

            if (headerAdded || rowsChanged) {
                hasAnyChanges = true;
                return {
                    ...sheet,
                    headers: updatedHeaders,
                    rows: updatedRows,
                };
            }
            return sheet;
        });

        if (hasAnyChanges) {
            setSheets(newSheets);
        }
    }, [coursesList, sheets]);

    // Initialize & sync aircraft license split mappings
    useEffect(() => {
        if (!sheets.length || !combinationsList.length) return;

        const licenseSheet = sheets.find((s) => sectionForSheet(s.name) === 'aircraftLicense');
        if (!licenseSheet) return;

        const licHeader = licenseSheet.headers.find((h) => normalizeKey(h) === 'aircraftlicense');
        if (!licHeader) return;

        setAircraftOriginalRawMap((prev) => {
            const updated = { ...prev };
            let changed = false;
            licenseSheet.rows.forEach((row) => {
                if (updated[row.rowIndex] === undefined) {
                    updated[row.rowIndex] = row.data[licHeader]?.trim() ?? '';
                    changed = true;
                }
            });
            return changed ? updated : prev;
        });

        setAircraftRowMappings((prev) => {
            let changed = false;
            const updated = { ...prev };

            licenseSheet.rows.forEach((row) => {
                const rawVal = row.data[licHeader]?.trim() ?? '';
                // Seed a row once and leave it alone after that. Re-seeding an
                // empty list would resurrect combinations the user deleted,
                // since the display text falls back to the original raw value.
                // A genuine edit to the raw text is re-split by saveEditRow.
                if (updated[row.rowIndex] === undefined) {
                    const split = parseAndSplitAircraftLicense(rawVal, combinationsList, `row-${row.rowIndex}`);
                    updated[row.rowIndex] = split;
                    changed = true;
                }
            });

            return changed ? updated : prev;
        });
    }, [sheets, combinationsList]);

    /**
     * Push the recomputed Aircraft License text into every place that holds it.
     *
     * The open row editor keeps its own copy of the row (editingRowData), and
     * saving writes that copy back over the row. Without updating it here the
     * cell would keep showing the pre-edit text, and saving would re-split from
     * it and throw the mapping away.
     */
    const syncAircraftLicenseDisplay = useCallback(
        (rowIndex: number, updatedList: SplitAircraftCombinationItem[]) => {
            const licenseSheet = sheetsRef.current.find(
                (sheet) => sectionForSheet(sheet.name) === 'aircraftLicense'
            );
            const licHeader = licenseSheet?.headers.find((h) => normalizeKey(h) === 'aircraftlicense');
            if (!licenseSheet || !licHeader) return;

            const rowObj = licenseSheet.rows.find((r) => r.rowIndex === rowIndex);
            const originalRaw =
                aircraftOriginalRawMapRef.current[rowIndex] || rowObj?.data[licHeader] || '';
            const newDisplayText = computeRowAircraftLicenseDisplay(
                updatedList,
                combinationsList,
                originalRaw
            );

            setSheets((prevSheets) =>
                prevSheets.map((sheet) => {
                    if (sectionForSheet(sheet.name) !== 'aircraftLicense') return sheet;
                    return {
                        ...sheet,
                        rows: sheet.rows.map((r) =>
                            r.rowIndex === rowIndex
                                ? { ...r, data: { ...r.data, [licHeader]: newDisplayText } }
                                : r
                        ),
                    };
                })
            );

            if (editingRowIndexRef.current === rowIndex) {
                setEditingRowData((prev) =>
                    prev[licHeader] === newDisplayText
                        ? prev
                        : { ...prev, [licHeader]: newDisplayText }
                );
            }
        },
        [combinationsList]
    );

    const handleUpdateSplitItemCombination = useCallback(
        (rowIndex: number, itemId: string, combinationId: number | null) => {
            const selectedComb = combinationsList.find((c) => c.id === combinationId);
            const currentList = aircraftRowMappingsRef.current[rowIndex] ?? [];
            const updated = currentList.map((item) => {
                if (item.id !== itemId) return item;
                return {
                    ...item,
                    family: selectedComb ? selectedComb.familyCode : item.family,
                    series: selectedComb ? selectedComb.series : item.series,
                    engine: selectedComb ? selectedComb.engineCode : item.engine,
                    combinationId: combinationId,
                    displayLabel: selectedComb ? selectedComb.displayLabel : null,
                    matched: Boolean(combinationId),
                };
            });

            setAircraftRowMappings((prev) => ({ ...prev, [rowIndex]: updated }));
            syncAircraftLicenseDisplay(rowIndex, updated);
        },
        [combinationsList, syncAircraftLicenseDisplay]
    );

    const handleDeleteSplitItem = useCallback((rowIndex: number, itemId: string) => {
        const currentList = aircraftRowMappingsRef.current[rowIndex] ?? [];
        const updated = currentList.filter((item) => item.id !== itemId);

        setAircraftRowMappings((prev) => ({ ...prev, [rowIndex]: updated }));
        syncAircraftLicenseDisplay(rowIndex, updated);
    }, [syncAircraftLicenseDisplay]);

    const handleAddSplitItem = useCallback((rowIndex: number) => {
        const currentList = aircraftRowMappingsRef.current[rowIndex] ?? [];
        const newItem: SplitAircraftCombinationItem = {
            id: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            originalText: 'New Combination',
            family: '',
            series: '',
            engine: null,
            combinationId: null,
            displayLabel: null,
            matched: false,
        };
        const updated = [...currentList, newItem];

        setAircraftRowMappings((prev) => ({ ...prev, [rowIndex]: updated }));
        syncAircraftLicenseDisplay(rowIndex, updated);
        setExpandedAircraftRows((prev) => new Set(prev).add(rowIndex));
    }, [syncAircraftLicenseDisplay]);

    const renderExpandedAircraftRow = (
        row: ParsedSheet['rows'][number],
        mappings: SplitAircraftCombinationItem[],
        isEditable: boolean = false
    ) => {
        return (
            <tr key={`expanded-${row.rowIndex}`} data-editing-row={isEditable || undefined} className="bg-slate-100/60 dark:bg-slate-900/60 border-b">
                <td colSpan={activeSheet.headers.length + 2} className="p-0">
                    <div className="p-3 bg-slate-100/80 dark:bg-slate-900/80 border-y border-slate-200 dark:border-slate-800">
                        {/* Nested card container with left accent border */}
                        <div className="border border-blue-200/90 dark:border-blue-900/60 rounded-lg bg-white dark:bg-slate-950 shadow-sm border-l-4 border-l-blue-500">
                            {/* Sticky header bar of the expanded section - sticks at top-[41px] directly under main table thead */}
                            <div className="sticky top-[41px] z-30 bg-slate-100 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 rounded-t-md px-3.5 h-9 flex items-center justify-between gap-3 shadow-xs">
                                <div className="flex items-center gap-2 flex-wrap">
                                    <span className="font-bold text-xs text-blue-900 dark:text-blue-300">
                                        Row #{row.rowIndex} Aircraft License Combinations
                                    </span>
                                    <Badge className="bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200 text-[11px]">
                                        {mappings.length} {mappings.length === 1 ? 'Record' : 'Records'}
                                    </Badge>
                                    {isEditable ? (
                                        <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 text-[10px] font-semibold border border-amber-300">
                                            Editing Mode
                                        </Badge>
                                    ) : (
                                        <Badge className="text-slate-500 dark:text-slate-400 border-slate-300 dark:border-slate-700 text-[10px]">
                                            View Only
                                        </Badge>
                                    )}
                                    {mappings.some((m) => !m.combinationId) ? (
                                        <span className="inline-flex items-center gap-1.5 text-[11px] text-red-700 dark:text-red-300 font-semibold bg-red-50 dark:bg-red-950/40 px-2 py-0.5 rounded border border-red-200 dark:border-red-800">
                                            <AlertCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                                            {mappings.filter((m) => !m.combinationId).length} combination(s) unmapped
                                        </span>
                                    ) : (
                                        <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-300 font-medium">
                                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                            All combinations mapped
                                        </span>
                                    )}
                                </div>
                                {isEditable ? (
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => handleAddSplitItem(row.rowIndex)}
                                        className="h-6 px-2 text-xs gap-1 border-dashed hover:border-primary hover:text-primary bg-white dark:bg-slate-900 cursor-pointer"
                                    >
                                        <Plus className="w-3 h-3" />
                                        Add Combination
                                    </Button>
                                ) : (
                                    <span className="text-[11px] text-slate-400 dark:text-slate-500 italic">
                                        Click Edit row in Actions to modify
                                    </span>
                                )}
                            </div>

                            {/* Combinations Table with sticky column headers - sticks at top-[77px] */}
                            <table className="w-full text-xs border-separate border-spacing-0">
                                <thead className="sticky top-[77px] z-20 bg-slate-200/95 dark:bg-slate-800/95 text-slate-700 dark:text-slate-300 shadow-xs backdrop-blur-xs">
                                    <tr className="border-b border-slate-300 dark:border-slate-700">
                                        <th className="w-12 px-3 py-1.5 text-center font-semibold border-b border-slate-300 dark:border-slate-700">#</th>
                                        <th className="px-3 py-1.5 text-left font-semibold border-b border-slate-300 dark:border-slate-700 min-w-[110px]">Family</th>
                                        <th className="px-3 py-1.5 text-left font-semibold border-b border-slate-300 dark:border-slate-700 min-w-[80px]">Series</th>
                                        <th className="px-3 py-1.5 text-left font-semibold border-b border-slate-300 dark:border-slate-700 min-w-[120px]">Engine</th>
                                        <th className="px-3 py-1.5 text-left font-semibold border-b border-slate-300 dark:border-slate-700 min-w-[280px]">
                                            System Combination (/master/aircraft-engine-combination)
                                        </th>
                                        <th className="px-3 py-1.5 text-left font-semibold border-b border-slate-300 dark:border-slate-700 w-40">Status</th>
                                        <th className="px-3 py-1.5 text-center font-semibold border-b border-slate-300 dark:border-slate-700 w-16">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {mappings.length === 0 ? (
                                        <tr>
                                            <td colSpan={7} className="px-3 py-4 text-center text-muted-foreground">
                                                No combinations. Click &quot;Add Combination&quot; to add one.
                                            </td>
                                        </tr>
                                    ) : (
                                        mappings.map((item, itemIdx) => {
                                            const isMatched = Boolean(item.combinationId);
                                            return (
                                                <tr
                                                    key={item.id}
                                                    className={cn(
                                                        'transition-colors',
                                                        !isMatched
                                                            ? 'bg-red-50/40 dark:bg-red-950/20'
                                                            : 'hover:bg-slate-50/80 dark:hover:bg-slate-900/40'
                                                    )}
                                                >
                                                    <td className="px-3 py-2 text-center font-mono text-muted-foreground">
                                                        {row.rowIndex}.{itemIdx + 1}
                                                    </td>
                                                    <td className="px-3 py-2 font-medium text-slate-800 dark:text-slate-200">
                                                        <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-xs">
                                                            {item.family || item.originalText || '-'}
                                                        </span>
                                                    </td>
                                                    <td className="px-3 py-2 font-medium text-slate-800 dark:text-slate-200">
                                                        <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-xs">
                                                            {item.series || '-'}
                                                        </span>
                                                    </td>
                                                    <td className="px-3 py-2 font-medium text-slate-800 dark:text-slate-200">
                                                        <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-xs">
                                                            {item.engine || '-'}
                                                        </span>
                                                    </td>
                                                    <td className="px-3 py-2">
                                                        <CombinationSearchSelect
                                                            value={item.combinationId}
                                                            onChange={(val) => {
                                                                handleUpdateSplitItemCombination(
                                                                    row.rowIndex,
                                                                    item.id,
                                                                    val
                                                                );
                                                            }}
                                                            combinations={combinationsList}
                                                            isMatched={isMatched}
                                                            disabled={!isEditable}
                                                        />
                                                    </td>
                                                    <td className="px-3 py-2 whitespace-nowrap">
                                                        {isMatched ? (
                                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                                                                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                                                Mapped (ID: {item.combinationId})
                                                            </span>
                                                        ) : (
                                                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-semibold bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300 border border-red-200 dark:border-red-800">
                                                                <AlertCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                                                                Unmapped (Required)
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="px-3 py-2 text-center">
                                                        {isEditable ? (
                                                            <button
                                                                type="button"
                                                                onClick={() => handleDeleteSplitItem(row.rowIndex, item.id)}
                                                                className="inline-flex items-center justify-center w-6 h-6 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/60 transition-colors cursor-pointer"
                                                                title="Remove this combination"
                                                            >
                                                                <Trash2 className="w-3.5 h-3.5" />
                                                            </button>
                                                        ) : (
                                                            <span className="text-slate-300 dark:text-slate-700 font-mono">-</span>
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </td>
            </tr>
        );
    };

    // Row editing state
    const [editingRowIndex, setEditingRowIndex] = useState<number | null>(null);
    const [editingRowData, setEditingRowData] = useState<Record<string, string>>({});
    editingRowIndexRef.current = editingRowIndex;
    const isRowEditOpen = editingRowIndex !== null;

    /** One row is edited at a time: other rows, sheet tabs, Add Row, Validate and Import wait until it is saved or cancelled. */
    const warnRowEditOpen = useCallback(() => {
        toast.warning(`Save or cancel your changes to row ${editingRowIndexRef.current} first.`);
    }, []);

    const activeSheet = sheets[activeSheetIndex];
    const activeSheetSection = activeSheet ? sectionForSheet(activeSheet.name) : null;
    const totalRows = useMemo(() => {
        return sheets.reduce((sum, s) => {
            const sec = sectionForSheet(s.name);
            if (sec === 'aircraftLicense') {
                let count = 0;
                s.rows.forEach((r) => {
                    const mappings = aircraftRowMappings[r.rowIndex];
                    count += mappings && mappings.length > 0 ? mappings.length : 1;
                });
                return sum + count;
            }
            return sum + s.rows.length;
        }, 0);
    }, [sheets, aircraftRowMappings]);

    const resetState = useCallback(() => {
        setFileName('');
        setSheets([]);
        setActiveSheetIndex(0);
        setHasFile(false);
        setIsLoading(false);
        setIsImporting(false);
        setEditingRowIndex(null);
        setEditingRowData({});
        setAircraftRowMappings({});
        setAircraftOriginalRawMap({});
        setExpandedAircraftRows(new Set());
        setImportResult(null);
        setImportSent(new Map());
        setMappingWarnings([]);
        setIsValidating(false);
        setValidationResult(null);
        setIssuesExpanded(false);
        setServerRowErrors([]);
        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
    }, []);

    const handleClose = useCallback(() => {
        resetState();
        onClose();
    }, [resetState, onClose]);

    // ── Leaving guard ──
    // A loaded file that has not been imported yet is work in progress: the dialog closes only from its
    // close buttons, closing asks first, and refresh / tab close / browser Back ask before the data is lost.
    const hasUnsavedImport = isOpen && hasFile && !importResult;
    const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);

    const requestClose = useCallback(() => {
        if (isImporting || isValidating) return;
        if (hasUnsavedImport) {
            setConfirmDiscardOpen(true);
            return;
        }
        handleClose();
    }, [isImporting, isValidating, hasUnsavedImport, handleClose]);

    // ── Delete a whole sheet (right-click a sheet tab) ──
    const [sheetPendingDelete, setSheetPendingDelete] = useState<number | null>(null);

    const deleteSheet = useCallback((index: number) => {
        const removed = sheets[index];
        if (!removed) return;
        if (sheets.length === 1) {
            // Nothing left to import: back to choosing a file
            resetState();
            toast.success(`Sheet "${removed.name}" removed`);
            return;
        }
        setSheets((prev) => prev.filter((_, i) => i !== index));
        setActiveSheetIndex((prev) => (prev > index ? prev - 1 : Math.min(prev, sheets.length - 2)));
        setServerRowErrors((prev) => prev.filter((e) => e.sheetName !== removed.name));
        if (sectionForSheet(removed.name) === 'aircraftLicense') {
            setAircraftRowMappings({});
            setExpandedAircraftRows(new Set());
        }
        // The payload changed, so the last validation no longer applies
        setValidationResult(null);
        toast.success(`Sheet "${removed.name}" removed from this import`);
    }, [sheets, resetState]);

    useEffect(() => {
        if (!hasUnsavedImport) return;

        const onBeforeUnload = (e: BeforeUnloadEvent) => {
            e.preventDefault();
            e.returnValue = '';
        };

        // Browser Back: a guard entry for the same URL absorbs the first Back press. Next.js's own history
        // state is copied into it so the App Router treats it as the current page instead of reloading.
        window.history.pushState({ ...(window.history.state ?? {}), staffImportGuard: true }, '', window.location.href);
        const onPopState = () => {
            window.history.pushState({ ...(window.history.state ?? {}), staffImportGuard: true }, '', window.location.href);
            setConfirmDiscardOpen(true);
        };

        window.addEventListener('beforeunload', onBeforeUnload);
        window.addEventListener('popstate', onPopState);
        return () => {
            window.removeEventListener('beforeunload', onBeforeUnload);
            window.removeEventListener('popstate', onPopState);
            // Drop the guard entry so Back works normally again
            if (window.history.state?.staffImportGuard) window.history.back();
        };
    }, [hasUnsavedImport]);

    const startEditRow = useCallback((row: ParsedStaffRow) => {
        if (editingRowIndex !== null && editingRowIndex !== row.rowIndex) {
            warnRowEditOpen();
            return;
        }
        if (activeSheetSection === 'aircraftLicense') {
            setExpandedAircraftRows((prev) => {
                const next = new Set(prev);
                if (editingRowIndex !== null && editingRowIndex !== row.rowIndex) {
                    next.delete(editingRowIndex);
                }
                next.add(row.rowIndex);
                return next;
            });
        }
        setEditingRowIndex(row.rowIndex);
        const data = { ...row.data };
        Object.keys(data).forEach((k) => {
            if (isDateColumn(k) && data[k] && data[k].trim().toLowerCase() !== 'never' && data[k].trim().toLowerCase() !== 'never expire') {
                data[k] = formatExcelDate(data[k], true);
            }
        });
        setEditingRowData(data);
    }, [activeSheetSection, editingRowIndex, warnRowEditOpen]);

    const cancelEditRow = useCallback(() => {
        if (editingRowIndex !== null && activeSheetSection === 'aircraftLicense') {
            setExpandedAircraftRows((prev) => {
                const next = new Set(prev);
                next.delete(editingRowIndex);
                return next;
            });
        }
        setEditingRowIndex(null);
        setEditingRowData({});
    }, [editingRowIndex, activeSheetSection]);

    const saveEditRow = useCallback(() => {
        if (editingRowIndex === null) return;
        setSheets((prevSheets) => {
            return prevSheets.map((sheet, sIdx) => {
                if (sIdx !== activeSheetIndex) return sheet;
                // The user has acted on this row, so the server's verdict on it no longer holds.
                setServerRowErrors((prev) =>
                    prev.filter((e) => !(e.sheetName === sheet.name && e.rowIndex === editingRowIndex))
                );
                const normalizedData = { ...editingRowData };
                Object.keys(normalizedData).forEach((k) => {
                    const val = normalizedData[k];
                    if (val && typeof val === 'string') {
                        if (val.trim().toLowerCase() === 'never' || val.trim().toLowerCase() === 'never expire') {
                            normalizedData[k] = 'Never';
                        } else if (isDateColumn(k)) {
                            normalizedData[k] = formatExcelDate(val, true);
                        }
                    }
                });

                if (sectionForSheet(sheet.name) === 'aircraftLicense') {
                    const licHeader = sheet.headers.find((h) => normalizeKey(h) === 'aircraftlicense');
                    if (licHeader) {
                        const oldVal = sheet.rows.find((r) => r.rowIndex === editingRowIndex)?.data[licHeader];
                        const newVal = normalizedData[licHeader];
                        if (oldVal !== newVal) {
                            const split = parseAndSplitAircraftLicense(newVal ?? '', combinationsList, `row-${editingRowIndex}`);
                            setAircraftRowMappings((prev) => ({
                                ...prev,
                                [editingRowIndex]: split,
                            }));
                            setAircraftOriginalRawMap((prev) => ({
                                ...prev,
                                [editingRowIndex]: newVal ?? '',
                            }));
                        }
                    }
                }

                return {
                    ...sheet,
                    rows: sheet.rows.map((r) => {
                        if (r.rowIndex !== editingRowIndex) return r;
                        return {
                            ...r,
                            data: normalizedData,
                        };
                    }),
                };
            });
        });
        if (activeSheetSection === 'aircraftLicense' && editingRowIndex !== null) {
            setExpandedAircraftRows((prev) => {
                const next = new Set(prev);
                next.delete(editingRowIndex);
                return next;
            });
        }
        toast.success(`Row ${editingRowIndex} updated successfully`);
        setEditingRowIndex(null);
        setEditingRowData({});
    }, [editingRowIndex, editingRowData, activeSheetIndex, combinationsList, activeSheetSection]);

    const deleteRow = useCallback((rowIndex: number) => {
        if (editingRowIndexRef.current !== null && editingRowIndexRef.current !== rowIndex) {
            warnRowEditOpen();
            return;
        }
        setSheets((prevSheets) => {
            return prevSheets.map((sheet, sIdx) => {
                if (sIdx !== activeSheetIndex) return sheet;
                // Rows below the deleted one are renumbered, so move their server errors with them.
                setServerRowErrors((prev) =>
                    prev
                        .filter((e) => !(e.sheetName === sheet.name && e.rowIndex === rowIndex))
                        .map((e) =>
                            e.sheetName === sheet.name && e.rowIndex > rowIndex
                                ? { ...e, rowIndex: e.rowIndex - 1 }
                                : e
                        )
                );
                const updatedRows = sheet.rows
                    .filter((r) => r.rowIndex !== rowIndex)
                    .map((r, idx) => ({
                        ...r,
                        rowIndex: idx + 1,
                    }));

                if (sectionForSheet(sheet.name) === 'aircraftLicense') {
                    setAircraftRowMappings((prev) => {
                        const next: Record<number, SplitAircraftCombinationItem[]> = {};
                        let newIdx = 1;
                        sheet.rows.forEach((r) => {
                            if (r.rowIndex !== rowIndex) {
                                if (prev[r.rowIndex]) {
                                    next[newIdx] = prev[r.rowIndex];
                                }
                                newIdx++;
                            }
                        });
                        return next;
                    });
                    setAircraftOriginalRawMap((prev) => {
                        const next: Record<number, string> = {};
                        let newIdx = 1;
                        sheet.rows.forEach((r) => {
                            if (r.rowIndex !== rowIndex) {
                                if (prev[r.rowIndex] !== undefined) {
                                    next[newIdx] = prev[r.rowIndex];
                                }
                                newIdx++;
                            }
                        });
                        return next;
                    });
                    setExpandedAircraftRows((prev) => {
                        const next = new Set<number>();
                        let newIdx = 1;
                        sheet.rows.forEach((r) => {
                            if (r.rowIndex !== rowIndex) {
                                if (prev.has(r.rowIndex)) {
                                    next.add(newIdx);
                                }
                                newIdx++;
                            }
                        });
                        return next;
                    });
                }

                return {
                    ...sheet,
                    rows: updatedRows,
                };
            });
        });
        if (editingRowIndex === rowIndex) {
            setEditingRowIndex(null);
            setEditingRowData({});
        }
        toast.success(`Row ${rowIndex} deleted successfully`);
    }, [activeSheetIndex, editingRowIndex, warnRowEditOpen]);

    const handleAddRow = useCallback(() => {
        if (!activeSheet) return;
        if (editingRowIndexRef.current !== null) {
            warnRowEditOpen();
            return;
        }
        const newRowIndex = activeSheet.rows.length + 1;
        const emptyData: Record<string, string> = {};
        activeSheet.headers.forEach((h) => {
            emptyData[h] = activeSheetSection === 'staffInfo' && STATION_COLUMNS.includes(normalizeKey(h))
                ? DEFAULT_IMPORT_STATION
                : '';
        });
        const newRow: ParsedStaffRow = {
            rowIndex: newRowIndex,
            data: emptyData,
        };
        setSheets((prevSheets) => {
            return prevSheets.map((sheet, sIdx) => {
                if (sIdx !== activeSheetIndex) return sheet;
                return {
                    ...sheet,
                    rows: [...sheet.rows, newRow],
                };
            });
        });
        setEditingRowIndex(newRowIndex);
        setEditingRowData(emptyData);
    }, [activeSheet, activeSheetIndex, activeSheetSection, warnRowEditOpen]);

    const parseSheet = (worksheet: XLSX.WorkSheet, sheetName: string): ParsedSheet | null => {
        const jsonData = XLSX.utils.sheet_to_json<Record<string, any>>(worksheet, { defval: '' });
        if (jsonData.length === 0) return null;

        // Column position of each header in the worksheet, before any columns are added or dropped below
        const sourceHeaders = Object.keys(jsonData[0]);
        const sourceColIndex = new Map(sourceHeaders.map((h, i) => [h, i]));

        // SheetJS names a column with no header "__EMPTY", "__EMPTY_1", … — this happens when the sheet's
        // range reaches past the last real column (e.g. a formatted but blank cell). Drop those that hold no data.
        let headers = sourceHeaders.filter(
            (h) => !isBlankHeaderColumn(h) || jsonData.some((row) => String(row[h] ?? '').trim() !== '')
        );
        const section = sectionForSheet(sheetName);
        if (section === 'trainingRecords') {
            const hasCourseCode = headers.some((h) => normalizeKey(h) === 'coursecode');
            if (!hasCourseCode) {
                const tcIdx = headers.findIndex((h) => {
                    const nh = normalizeKey(h);
                    return nh === 'trainingcourse' || nh === 'coursename';
                });
                if (tcIdx >= 0) {
                    headers = [
                        ...headers.slice(0, tcIdx),
                        'Course Code',
                        ...headers.slice(tcIdx),
                    ];
                } else {
                    headers = ['Course Code', ...headers];
                }
            }
        }

        // Staff Info always gets a Station column; blanks default to BKK below.
        let stationHeader: string | null = null;
        if (section === 'staffInfo') {
            stationHeader = headers.find((h) => STATION_COLUMNS.includes(normalizeKey(h))) ?? null;
            if (!stationHeader) {
                stationHeader = 'Station';
                const posIdx = headers.findIndex((h) => POSITION_COLUMNS.includes(normalizeKey(h)));
                headers = posIdx >= 0
                    ? [...headers.slice(0, posIdx + 1), stationHeader, ...headers.slice(posIdx + 1)]
                    : [...headers, stationHeader];
            }
        }

        // Employee ID columns are read from the formatted text (w) to preserve leading zeros
        const isEmployeeIdHeader = (h: string) => {
            const nk = normalizeKey(h);
            return nk === 'employeeid' || nk === 'employeeno' || nk === 'employeecode';
        };

        // Helper: get formatted text from worksheet cell (preserves leading zeros)
        const getFormattedCellValue = (rowIdx: number, colIdx: number): string | null => {
            const range = XLSX.utils.decode_range(worksheet['!ref'] || 'A1');
            const cellAddress = XLSX.utils.encode_cell({ r: rowIdx + 1 + range.s.r, c: colIdx + range.s.c }); // +1 for header row
            const cell = worksheet[cellAddress];
            if (!cell) return null;
            // Use formatted text (w) if available, otherwise fall back to value (v)
            if (cell.w !== undefined) return cell.w;
            if (cell.v !== undefined) return String(cell.v);
            return null;
        };

        const rows: ParsedStaffRow[] = jsonData.map((row, index) => ({
            rowIndex: index + 1,
            data: headers.reduce((acc, header) => {
                if (header === stationHeader) {
                    acc[header] = String(row[header] ?? '').trim() || DEFAULT_IMPORT_STATION;
                    return acc;
                }
                const isDate = isDateColumn(header);
                // For Employee ID columns, use the formatted text from worksheet to preserve leading zeros
                const colIdx = sourceColIndex.get(header);
                if (colIdx !== undefined && isEmployeeIdHeader(header)) {
                    const formatted = getFormattedCellValue(index, colIdx);
                    acc[header] = formatted !== null ? formatted : formatExcelDate(row[header] ?? '', isDate);
                } else {
                    acc[header] = formatExcelDate(row[header] ?? '', isDate);
                }
                return acc;
            }, {} as Record<string, string>),
        }));

        return { name: sheetName, headers, rows };
    };

    const processFile = useCallback(async (file: File) => {
        setIsLoading(true);
        setFileName(file.name);

        try {
            const buffer = await file.arrayBuffer();
            const workbook = XLSX.read(buffer, { type: 'array' });

            const parsedSheets: ParsedSheet[] = [];
            for (const sheetName of workbook.SheetNames) {
                // "_PositionMaster", "_StationsMaster", … are dropdown sources in the template, not import data
                if (isMasterDataSheet(sheetName)) continue;
                const worksheet = workbook.Sheets[sheetName];
                const parsed = parseSheet(worksheet, sheetName);
                if (parsed) {
                    parsedSheets.push(parsed);
                }
            }

            if (parsedSheets.length === 0) {
                toast.error('Excel file contains no data');
                resetState();
                return;
            }

            setSheets(parsedSheets);
            setActiveSheetIndex(0);
            setHasFile(true);
        } catch (error) {
            console.error('Failed to parse Excel file:', error);
            toast.error('Failed to read Excel file');
            resetState();
        } finally {
            setIsLoading(false);
        }
    }, [resetState]);

    useEffect(() => {
        if (initialFile && isOpen) {
            processFile(initialFile);
        }
    }, [initialFile, isOpen, processFile]);

    const handleFileSelect = useCallback(async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;
        await processFile(file);
    }, [processFile]);

    // Validation helpers
    /**
     * Rows in a sheet that carry any blocking problem.
     *
     * Counted as distinct rows, so a row that is both missing a Category and
     * pointing at an unknown Employee ID is reported once.
     */
    /** Rows whose Position / Category / Course Code / Aircraft License is not in the master list. */
    const getUnmappedRows = useCallback(
        (sheet: ParsedSheet): Set<number> => {
            const section = sectionForSheet(sheet.name);
            const badRows = new Set<number>();

            if (section === 'staffInfo') {
                sheet.rows.forEach((r) => {
                    if (getStaffInfoProblems(sheet, r).length > 0) badRows.add(r.rowIndex);
                });
            }

            if (section === 'amelLicense') {
                const catHeader = sheet.headers.find((h) => normalizeKey(h) === 'category');
                if (catHeader) {
                    sheet.rows.forEach((r) => {
                        const val = r.data[catHeader];
                        if (!val || !findMatchingOption(val, amelCategoriesList)) badRows.add(r.rowIndex);
                    });
                }
            }

            if (section === 'trainingRecords') {
                const courseCodeHeader = sheet.headers.find((h) => normalizeKey(h) === 'coursecode');
                const trainingCourseHeader = sheet.headers.find((h) => {
                    const nh = normalizeKey(h);
                    return nh === 'trainingcourse' || nh === 'coursename';
                });
                sheet.rows.forEach((r) => {
                    const codeVal = courseCodeHeader ? r.data[courseCodeHeader] : '';
                    const nameVal = trainingCourseHeader ? r.data[trainingCourseHeader] : '';
                    const matched =
                        findMatchingCourse(codeVal, coursesList) ||
                        findMatchingCourse(nameVal, coursesList);
                    if (!matched) badRows.add(r.rowIndex);
                });
            }

            if (section === 'aircraftLicense') {
                sheet.rows.forEach((r) => {
                    const mappings = aircraftRowMappings[r.rowIndex] || [];
                    if (mappings.length === 0 || mappings.some((m) => !m.combinationId)) {
                        badRows.add(r.rowIndex);
                    }
                });
            }

            return badRows;
        },
        [getStaffInfoProblems, amelCategoriesList, coursesList, aircraftRowMappings]
    );

    const getSheetErrors = useCallback(
        (sheet: ParsedSheet): number => {
            const badRows = new Set<number>(unknownEmployeeRowsBySheet.get(sheet.name) ?? []);
            for (const rowIndex of nameMismatchCells.get(sheet.name)?.keys() ?? []) {
                badRows.add(rowIndex);
            }
            for (const rowIndex of serverRowErrorsBySheet.get(sheet.name)?.keys() ?? []) {
                badRows.add(rowIndex);
            }
            for (const rowIndex of getUnmappedRows(sheet)) {
                badRows.add(rowIndex);
            }
            return badRows.size;
        },
        [getUnmappedRows, unknownEmployeeRowsBySheet, nameMismatchCells, serverRowErrorsBySheet]
    );

    /** Server row errors on the active sheet, in row order. */
    const activeSheetServerErrors = useMemo(() => {
        if (!activeSheet) return [];
        const rows = serverRowErrorsBySheet.get(activeSheet.name);
        if (!rows) return [];
        return Array.from(rows.entries())
            .sort(([a], [b]) => a - b)
            .map(([rowIndex, messages]) => ({ rowIndex, messages }));
    }, [activeSheet, serverRowErrorsBySheet]);

    const activeSheetUnknownEmployeeIds = useMemo(() => {
        if (!activeSheet) return [];
        const ids = unknownEmployeeIssues
            .filter((issue) => issue.sheetName === activeSheet.name)
            .map((issue) => issue.employeeId);
        return Array.from(new Set(ids));
    }, [activeSheet, unknownEmployeeIssues]);

    const activeSheetNameMismatches = useMemo(() => {
        if (!activeSheet) return [];
        return nameMismatchIssues.filter((issue) => issue.sheetName === activeSheet.name);
    }, [activeSheet, nameMismatchIssues]);

    /** Only the master-data misses, for the "unmapped" chip (getSheetErrors also counts name / ID / server issues). */
    const activeSheetUnmapped = useMemo(() => {
        if (!activeSheet) return 0;
        return getUnmappedRows(activeSheet).size;
    }, [activeSheet, getUnmappedRows]);

    /**
     * Run the local checks and build the request body.
     *
     * Shared by Validate and Import so both send exactly the same payload.
     * Returns null, after telling the user why, when the sheets are not ready.
     */
    const prepareImportPayload = useCallback((): { payload: ImportStaffRequest; sources: ImportPayloadSources } | null => {
        // Validate Position, Category, Course Code, and Aircraft License before submitting
        const invalidStaffInfo: string[] = [];
        const invalidCategoryRows: string[] = [];
        const invalidCourseRows: string[] = [];
        const invalidAircraftRows: string[] = [];

        sheets.forEach((sheet) => {
            const section = sectionForSheet(sheet.name);
            if (section === 'staffInfo') {
                sheet.rows.forEach((r) => {
                    const problems = getStaffInfoProblems(sheet, r);
                    if (problems.length > 0) invalidStaffInfo.push(`row ${r.rowIndex} (${problems.join(', ')})`);
                });
            }
            if (section === 'amelLicense') {
                const catHeader = sheet.headers.find((h) => normalizeKey(h) === 'category');
                if (catHeader) {
                    sheet.rows.forEach((r) => {
                        const val = r.data[catHeader];
                        if (!val || !findMatchingOption(val, amelCategoriesList)) {
                            invalidCategoryRows.push(`Row ${r.rowIndex}: "${val || '(empty)'}"`);
                        }
                    });
                }
            }
            if (section === 'trainingRecords') {
                const courseCodeHeader = sheet.headers.find((h) => normalizeKey(h) === 'coursecode');
                const trainingCourseHeader = sheet.headers.find((h) => {
                    const nh = normalizeKey(h);
                    return nh === 'trainingcourse' || nh === 'coursename';
                });
                sheet.rows.forEach((r) => {
                    const codeVal = courseCodeHeader ? r.data[courseCodeHeader] : '';
                    const nameVal = trainingCourseHeader ? r.data[trainingCourseHeader] : '';
                    const matched =
                        findMatchingCourse(codeVal, coursesList) ||
                        findMatchingCourse(nameVal, coursesList);
                    if (!matched) {
                        invalidCourseRows.push(
                            `Row ${r.rowIndex}: "${codeVal || nameVal || '(empty)'}"`
                        );
                    }
                });
            }
            if (section === 'aircraftLicense') {
                sheet.rows.forEach((r) => {
                    const mappings = aircraftRowMappings[r.rowIndex] || [];
                    if (mappings.length === 0 || mappings.some((m) => !m.combinationId)) {
                        invalidAircraftRows.push(`Row ${r.rowIndex}`);
                    }
                });
            }
        });

        // The system list has to be in hand before we can judge an Employee ID.
        if (!employeeIdsLoaded) {
            toast.error('Still checking existing staff. Please try again in a moment.');
            return null;
        }

        if (unknownEmployeeIssues.length > 0) {
            const ids = Array.from(new Set(unknownEmployeeIssues.map((i) => i.employeeId)));
            const shown = ids.slice(0, 5).map((id) => `"${id}"`).join(', ');
            const rest = ids.length > 5 ? ` and ${ids.length - 5} more` : '';
            toast.error(
                `Cannot import: Employee ID ${shown}${rest} ${ids.length > 1 ? 'are' : 'is'} not in the Staff Info tab and ${ids.length > 1 ? 'were' : 'was'} not found in the system. Add the staff to Staff Info, or correct the Employee ID.`
            );
            return null;
        }

        if (nameMismatchIssues.length > 0) {
            const first = nameMismatchIssues[0];
            const label = first.column === 'fullNameTh' ? 'Full Name (Thai)' : 'Full Name (English)';
            const rest =
                nameMismatchIssues.length > 1 ? ` (and ${nameMismatchIssues.length - 1} more)` : '';
            toast.error(
                `Cannot import: ${first.sheetName} row ${first.rowIndex} has ${label} "${first.value}" but Employee ID "${first.employeeId}" is on file as "${first.expected}"${rest}. Correct the name, or check that the row belongs to the right person.`
            );
            return null;
        }

        if (invalidStaffInfo.length > 0) {
            const more = invalidStaffInfo.length > 5 ? ` and ${invalidStaffInfo.length - 5} more` : '';
            toast.error(
                `Cannot import: Staff Info has values that are missing or not in the master list: ${invalidStaffInfo.slice(0, 5).join(', ')}${more}. Please fix them before importing.`
            );
            return null;
        }

        if (invalidCategoryRows.length > 0) {
            toast.error(
                `Cannot import: ${invalidCategoryRows.length} row(s) in AMEL License have invalid or unselected Category options. Please fix them before importing.`
            );
            return null;
        }

        if (invalidCourseRows.length > 0) {
            toast.error(
                `Cannot import: ${invalidCourseRows.length} row(s) in Training Records have invalid or unselected Course Code options. Please fix them before importing.`
            );
            return null;
        }

        if (invalidAircraftRows.length > 0) {
            toast.error(
                `Cannot import: ${invalidAircraftRows.length} row(s) in Aircraft License have unmapped or incomplete aircraft combinations. Please expand the row(s) to select a valid combination.`
            );
            return null;
        }

        const { payload, warnings, sources } = buildImportStaffPayload(sheets, {
            positions: positionsList,
            nationalTypes: nationalTypesList,
            jobGrades: jobGradesList,
            careerTracks: careerTracksList,
            employmentStatuses: employmentStatusesList,
            staffTypes: staffTypesList,
            stations: stationsList,
            aircraftLicenses: aircraftLicenses ?? [],
            aircraftCombinations: combinationsList,
            aircraftRowMappings: aircraftRowMappings,
            amelCategories: amelCategoriesList,
            courses: coursesList,
            titles: staffTitles,
        });
        setMappingWarnings(warnings);

        if (countImportStaffPayloadRows(payload) === 0) {
            toast.error('No importable data found. Please check sheet names and column headers.');
            return null;
        }
        if (payload.staffInfo.length === 0) {
            toast.error('No data found in "Staff Info" sheet');
            return null;
        }
        return { payload, sources };
    }, [sheets, positionsList, getStaffInfoProblems, nationalTypesList, jobGradesList, careerTracksList, employmentStatusesList, staffTypesList, stationsList, aircraftLicenses, combinationsList, aircraftRowMappings, amelCategoriesList, coursesList, staffTitles, unknownEmployeeIssues, nameMismatchIssues, employeeIdsLoaded]);

    // Any edit to the sheets makes the last validation stale.
    useEffect(() => {
        setValidationResult(null);
    }, [sheets, aircraftRowMappings]);

    const handleValidate = useCallback(async () => {
        if (editingRowIndexRef.current !== null) {
            warnRowEditOpen();
            return;
        }
        const prepared = prepareImportPayload();
        if (!prepared) return;

        setIsValidating(true);
        try {
            const raw = await validateImportStaff(prepared.payload);
            const { resolved, unresolved } = resolveValidationRowErrors(raw.rowErrors, prepared.sources);
            const result = { ...raw, errors: [...raw.errors, ...unresolved] };
            setServerRowErrors(resolved);
            setIssuesExpanded(resolved.length > 0);
            setValidationResult(result);

            // Take the user to the first sheet with a rejected row.
            if (resolved.length > 0) {
                const firstSheet = sheets.findIndex((sh) => resolved.some((e) => e.sheetName === sh.name));
                if (firstSheet >= 0) {
                    cancelEditRow();
                    setActiveSheetIndex(firstSheet);
                }
            }

            if (result.isValid) {
                toast.success(
                    result.warnings.length > 0
                        ? `Validation passed with ${result.warnings.length} warning(s)`
                        : 'Validation passed. Data is ready to import.'
                );
            } else {
                const total = resolved.length + result.errors.length;
                // Row errors are shown on their tabs; errors not tied to a row only have the toast.
                toast.error(
                    total > 0
                        ? `Validation failed: ${total} error(s) found`
                        : result.message || 'Validation did not pass. Import is not allowed.',
                    result.errors.length > 0
                        ? { description: result.errors.slice(0, 5).join('\n') + (result.errors.length > 5 ? `\n…and ${result.errors.length - 5} more` : '') }
                        : undefined
                );
            }
        } catch (error: any) {
            console.error('Validation failed:', error);
            setValidationResult(null);
            toast.error(error?.message || 'Failed to validate staff import');
        } finally {
            setIsValidating(false);
        }
    }, [prepareImportPayload, sheets, cancelEditRow]);

    const canImport = validationResult?.isValid === true;

    const handleImport = useCallback(async () => {
        if (editingRowIndexRef.current !== null) {
            warnRowEditOpen();
            return;
        }
        if (!canImport) {
            toast.error('Please validate the data and fix all errors before importing.');
            return;
        }
        const prepared = prepareImportPayload();
        if (!prepared) return;

        setIsImporting(true);
        try {
            const res = await importStaff(prepared.payload);

            if (!res.success) {
                // Same treatment as a failed validate: put row errors on their rows and lock Import again.
                const { resolved, unresolved } = resolveValidationRowErrors(res.rowErrors, prepared.sources);
                const errors = [...res.errors, ...unresolved];
                setServerRowErrors(resolved);
                setIssuesExpanded(resolved.length > 0);
                setValidationResult(null);
                if (resolved.length > 0) {
                    const firstSheet = sheets.findIndex((sh) => resolved.some((e) => e.sheetName === sh.name));
                    if (firstSheet >= 0) {
                        cancelEditRow();
                        setActiveSheetIndex(firstSheet);
                    }
                }
                const total = resolved.length + errors.length;
                toast.error(
                    total > 0 ? `Import failed: ${total} error(s) found` : res.message || 'Failed to import staff',
                    errors.length > 0
                        ? { description: errors.slice(0, 5).join('\n') + (errors.length > 5 ? `\n…and ${errors.length - 5} more` : '') }
                        : undefined
                );
                return;
            }

            setImportSent(summarizePayloadByEmployee(prepared.payload));
            setImportResult(res);
            const staffCount = res.staff.length;
            if (res.failedCount > 0) {
                toast.warning(`Import completed: ${staffCount - res.failedCount} of ${staffCount} staff imported, ${res.failedCount} failed`);
                onImportSuccess?.();
                return;
            }
            toast.success(
                staffCount > 1
                    ? `Imported ${staffCount} staff successfully`
                    : staffCount === 1
                        ? `${res.staff[0].isNewStaff ? 'New staff created' : 'Staff updated'} successfully${res.staff[0].employeeId ? ` (${res.staff[0].employeeId})` : ''}`
                        : 'Staff imported successfully'
            );
            onImportSuccess?.();
        } catch (error: any) {
            console.error('Import failed:', error);
            toast.error(error?.message || 'Failed to import staff');
        } finally {
            setIsImporting(false);
        }
    }, [canImport, prepareImportPayload, onImportSuccess, sheets, cancelEditRow]);

    return (
        <>
        <Dialog open={isOpen} onOpenChange={(open) => !open && requestClose()}>
            <DialogContent
                size="full"
                className="flex flex-col overflow-y-auto sm:rounded-none"
                // Close only from the close buttons, never by clicking outside or pressing Esc
                onInteractOutside={(e) => e.preventDefault()}
                onEscapeKeyDown={(e) => e.preventDefault()}
            >
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <FileSpreadsheet className="w-5 h-5 text-green-600" />
                        Import Staff from Excel
                    </DialogTitle>
                    <DialogDescription>
                        Select an Excel file (.xlsx) to import staff data. Review and edit data before importing.
                    </DialogDescription>
                </DialogHeader>

                {/* File Upload Area */}
                {!hasFile && (
                    <div
                        className="flex-1 border-2 border-dashed border-muted-foreground/25 rounded-lg p-8 flex flex-col items-center justify-center gap-4 cursor-pointer hover:border-primary/50 hover:bg-muted/30 transition-colors"
                        onClick={() => fileInputRef.current?.click()}
                    >
                        <div className="w-16 h-16 rounded-full bg-green-100 dark:bg-green-900/30 flex items-center justify-center">
                            <FileUp className="w-8 h-8 text-green-600" />
                        </div>
                        <div className="text-center">
                            <p className="font-medium">Click to select Excel file</p>
                            <p className="text-sm text-muted-foreground mt-1">Supports .xlsx, .xls</p>
                        </div>
                        {isLoading && (
                            <div className="flex items-center gap-2 text-primary">
                                <Loader2 className="w-4 h-4 animate-spin" />
                                <span className="text-sm">Reading file...</span>
                            </div>
                        )}
                    </div>
                )}

                <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx,.xls"
                    onChange={handleFileSelect}
                    style={{ display: 'none' }}
                />

                {/* Preview */}
                {!importResult && hasFile && activeSheet && (
                    <>
                        {/* File Info & Sheet Tabs */}
                        <div className="flex items-center justify-between gap-4 text-sm py-2 px-1 border-b">
                            <div className="flex items-center gap-2">
                                <FileSpreadsheet className="w-4 h-4 text-green-600 shrink-0" />
                                <span className="font-medium truncate max-w-[180px]">{fileName}</span>
                            </div>
                            <div className="flex items-center gap-2 text-muted-foreground">
                                <span>{totalRows} total rows</span>
                                <span>·</span>
                                <span>{sheets.length} sheet{sheets.length > 1 ? 's' : ''}</span>
                            </div>
                            <Button
                                variant="ghost"
                                size="sm"
                                className="text-muted-foreground shrink-0"
                                onClick={() => {
                                    resetState();
                                    fileInputRef.current?.click();
                                }}
                            >
                                Change File
                            </Button>
                        </div>

                        {/* Sheet Tabs */}
                        {sheets.length > 1 && (
                            <div className="flex items-center gap-1">
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 shrink-0"
                                    onClick={() => {
                                        if (isRowEditOpen) return warnRowEditOpen();
                                        if (activeSheetIndex > 0) {
                                            setActiveSheetIndex(activeSheetIndex - 1);
                                        }
                                    }}
                                    disabled={activeSheetIndex === 0}
                                >
                                    <ChevronLeft className="w-4 h-4" />
                                </Button>

                                <div className="flex items-center gap-1 overflow-x-auto flex-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg">
                                    {sheets.map((sheet, index) => {
                                        const isActive = activeSheetIndex === index;
                                        const errors = getSheetErrors(sheet);
                                        return (
                                            <ContextMenu key={`${sheet.name}-${index}`}>
                                            <ContextMenuTrigger asChild>
                                            <button
                                                title="Right-click for sheet options"
                                                onClick={() => {
                                                    if (index === activeSheetIndex) return;
                                                    if (isRowEditOpen) return warnRowEditOpen();
                                                    setActiveSheetIndex(index);
                                                }}
                                                className={cn(
                                                    'flex items-center gap-2 px-2.5 py-1 rounded-md transition-all whitespace-nowrap text-xs',
                                                    isActive && 'bg-primary text-primary-foreground shadow-sm',
                                                    !isActive && 'hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-400'
                                                )}
                                            >
                                                <span>{sheet.name}</span>
                                                <span
                                                    className={cn(
                                                        'text-xs px-1.5 py-0.5 rounded',
                                                        isActive
                                                            ? 'bg-primary-foreground/20 text-primary-foreground'
                                                            : 'bg-slate-200 dark:bg-slate-600'
                                                    )}
                                                >
                                                    {sheet.rows.length}
                                                </span>
                                                {errors > 0 && (
                                                    <span
                                                        className="w-2 h-2 rounded-full bg-red-500 shrink-0"
                                                        title={`${errors} row(s) require attention`}
                                                    />
                                                )}
                                            </button>
                                            </ContextMenuTrigger>
                                            <ContextMenuContent className="z-[9999] min-w-[200px]">
                                                <ContextMenuItem
                                                    disabled={isRowEditOpen || isValidating || isImporting}
                                                    onSelect={() => setSheetPendingDelete(index)}
                                                    className="gap-2 text-xs text-red-600 focus:text-red-700 focus:bg-red-50 dark:focus:bg-red-950/40"
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                    Delete sheet
                                                    {isRowEditOpen && <span className="ml-auto text-[10px] text-muted-foreground">Finish editing first</span>}
                                                </ContextMenuItem>
                                            </ContextMenuContent>
                                            </ContextMenu>
                                        );
                                    })}
                                </div>

                                <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 shrink-0"
                                    onClick={() => {
                                        if (isRowEditOpen) return warnRowEditOpen();
                                        if (activeSheetIndex < sheets.length - 1) {
                                            setActiveSheetIndex(activeSheetIndex + 1);
                                        }
                                    }}
                                    disabled={activeSheetIndex === sheets.length - 1}
                                >
                                    <ChevronRight className="w-4 h-4" />
                                </Button>
                            </div>
                        )}

                        {/* Active Sheet Info & Controls */}
                        <div className="flex flex-col gap-2">
                            <div className="flex items-center justify-between gap-4 text-xs text-muted-foreground px-1">
                                <div className="flex items-center gap-3 flex-wrap">
                                    <span className="font-semibold text-foreground">Sheet: {activeSheet.name}</span>
                                    <Badge color="default">{activeSheet.rows.length} rows</Badge>
                                    {activeSheetSection === 'aircraftLicense' && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                if (expandedAircraftRows.size === activeSheet.rows.length) {
                                                    setExpandedAircraftRows(new Set());
                                                } else {
                                                    setExpandedAircraftRows(new Set(activeSheet.rows.map((r) => r.rowIndex)));
                                                }
                                            }}
                                            className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-semibold bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300 border border-blue-200 hover:bg-blue-100 dark:hover:bg-blue-900/50 transition-colors cursor-pointer"
                                            title="Click to toggle expand all / collapse all combination records"
                                        >
                                            <ChevronDown className={cn("w-3.5 h-3.5 transition-transform duration-200", expandedAircraftRows.size === activeSheet.rows.length && "rotate-180")} />
                                            <span>
                                                {Object.values(aircraftRowMappings).reduce((acc, curr) => acc + curr.length, 0)} combinations to import
                                            </span>
                                            <span className="text-[10px] font-normal text-blue-600/80 dark:text-blue-400/80">
                                                ({expandedAircraftRows.size === activeSheet.rows.length ? 'collapse all' : 'expand all'})
                                            </span>
                                        </button>
                                    )}
                                    <Badge color="default">{activeSheet.headers.length} columns</Badge>
                                    <span className="text-xs text-muted-foreground/70 hidden md:inline">
                                        {activeSheetSection === 'aircraftLicense'
                                            ? '(Click chevron or badge to expand and manage split combinations)'
                                            : '(Double-click row to edit or use Actions)'}
                                    </span>
                                </div>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    className="h-8 gap-1.5 text-xs font-medium border-dashed hover:border-primary hover:text-primary"
                                    onClick={handleAddRow}
                                >
                                    <Plus className="w-3.5 h-3.5" />
                                    Add Row
                                </Button>
                            </div>

                            {/* All issues for this sheet in one compact bar; details expand into a scrollable box */}
                            {(() => {
                                const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
                                const unmappedField =
                                    activeSheetSection === 'staffInfo'
                                        ? 'Position, ID Type, Job Grade, Career Track, Employment Status or Staff Category'
                                        : activeSheetSection === 'amelLicense'
                                            ? 'Category'
                                            : activeSheetSection === 'aircraftLicense'
                                                ? 'Aircraft License'
                                                : 'Course Code';
                                const groups = [
                                    activeSheetServerErrors.length > 0 && {
                                        key: 'server',
                                        count: activeSheetServerErrors.length,
                                        label: plural(activeSheetServerErrors.length, 'validation error', 'validation errors'),
                                        title: 'Rejected by validation',
                                        lines: activeSheetServerErrors.map(({ rowIndex, messages }) => ({
                                            row: rowIndex,
                                            text: messages.join(' · '),
                                        })),
                                    },
                                    activeSheetUnknownEmployeeIds.length > 0 && {
                                        key: 'unknown',
                                        count: activeSheetUnknownEmployeeIds.length,
                                        label: plural(activeSheetUnknownEmployeeIds.length, 'unknown Employee ID', 'unknown Employee IDs'),
                                        title: 'Employee ID not in the Staff Info tab or the system',
                                        lines: [{
                                            row: null,
                                            text: `${activeSheetUnknownEmployeeIds.map((id) => `"${id}"`).join(', ')} — add the staff to the Staff Info tab, or correct the Employee ID.`,
                                        }],
                                    },
                                    activeSheetNameMismatches.length > 0 && {
                                        key: 'names',
                                        count: activeSheetNameMismatches.length,
                                        label: plural(activeSheetNameMismatches.length, 'name mismatch', 'name mismatches'),
                                        title: 'Name does not match the staff the Employee ID refers to',
                                        lines: activeSheetNameMismatches.map((issue) => ({
                                            row: issue.rowIndex,
                                            text: `${issue.employeeId} · ${issue.column === 'fullNameTh' ? 'Full Name (Thai)' : 'Full Name (English)'} is "${issue.value}", staff on file is "${issue.expected}"`,
                                        })),
                                    },
                                    activeSheetUnmapped > 0 && {
                                        key: 'unmapped',
                                        count: activeSheetUnmapped,
                                        label: `${activeSheetUnmapped} unmapped ${unmappedField}`,
                                        title: `Invalid or unmapped ${unmappedField}`,
                                        lines: [{
                                            row: null,
                                            text: `${plural(activeSheetUnmapped, 'row has', 'rows have')} a value that is not in the master list. Rows are marked in the table — edit or expand them to pick a valid option.`,
                                        }],
                                    },
                                ].filter(Boolean) as {
                                    key: string; count: number; label: string; title: string
                                    lines: { row: number | null; text: string }[]
                                }[];
                                if (groups.length === 0) return null;
                                const total = groups.reduce((sum, g) => sum + g.count, 0);

                                return (
                                    <div className="rounded-md border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/30 text-xs text-red-800 dark:text-red-200">
                                        <button
                                            type="button"
                                            onClick={() => setIssuesExpanded((v) => !v)}
                                            aria-expanded={issuesExpanded}
                                            className="flex w-full items-center gap-2 px-3 py-1.5 text-left cursor-pointer"
                                        >
                                            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                                            <span className="font-semibold shrink-0">
                                                {plural(total, 'issue', 'issues')}
                                            </span>
                                            <span className="flex min-w-0 flex-wrap items-center gap-1.5">
                                                {groups.map((g) => (
                                                    <span
                                                        key={g.key}
                                                        className="rounded-full border border-red-200 dark:border-red-800 bg-white/70 dark:bg-red-950/40 px-2 py-0.5 text-[11px] font-medium"
                                                    >
                                                        {g.label}
                                                    </span>
                                                ))}
                                            </span>
                                            <span className="ml-auto flex shrink-0 items-center gap-1 text-[11px] font-medium text-red-700 dark:text-red-300">
                                                {issuesExpanded ? 'Hide details' : 'Show details'}
                                                <ChevronDown className={cn('w-3.5 h-3.5 transition-transform', issuesExpanded && 'rotate-180')} />
                                            </span>
                                        </button>
                                        {issuesExpanded && (
                                            <div className="max-h-36 overflow-auto border-t border-red-200 dark:border-red-800 px-3 py-2 space-y-2.5">
                                                {groups.map((g) => (
                                                    <div key={g.key}>
                                                        <p className="font-semibold">{g.title}</p>
                                                        <ul className="mt-0.5 space-y-0.5">
                                                            {g.lines.map((line, i) => (
                                                                <li key={`${g.key}-${i}`} className="flex gap-2">
                                                                    {line.row !== null && (
                                                                        <span className="shrink-0 font-mono font-semibold tabular-nums">Row {line.row}</span>
                                                                    )}
                                                                    <span className="min-w-0">{line.text}</span>
                                                                </li>
                                                            ))}
                                                        </ul>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                );
                            })()}
                        </div>

                        {/* Scrollable Table with Fixed Header */}
                        <TooltipProvider delayDuration={0}>
                            <div className="flex-1 min-h-[200px] overflow-auto border rounded-lg">
                                <table className="w-full text-xs caption-bottom border-separate border-spacing-0">
                                    <thead className="sticky top-0 z-40 bg-slate-100 dark:bg-slate-800 shadow-sm">
                                        <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800">
                                            <th className={cn(
                                                "text-center sticky top-0 left-0 bg-slate-100 dark:bg-slate-800 z-50 px-2 py-2 font-semibold text-[11px] text-muted-foreground uppercase whitespace-nowrap border-r border-b border-slate-200 dark:border-slate-700 shadow-[2px_0_4px_-1px_rgba(0,0,0,0.08)]",
                                                activeSheetSection === 'aircraftLicense' ? 'w-[70px] min-w-[70px]' : 'w-[50px]'
                                            )}>
                                                #
                                            </th>
                                            {activeSheet.headers.map((header, idx) => {
                                                const isTruncated = isTruncatedColumn(header);
                                                return (
                                                    <th
                                                        key={idx}
                                                        className={cn(
                                                            'sticky top-0 bg-slate-100 dark:bg-slate-800 z-40 px-3 py-2 text-left font-semibold text-[11px] text-muted-foreground uppercase whitespace-nowrap border-b border-slate-200 dark:border-slate-700',
                                                            isTruncated ? 'w-[220px] max-w-[260px]' : 'min-w-[140px]'
                                                        )}
                                                    >
                                                        {header}
                                                    </th>
                                                );
                                            })}
                                            <th className="w-[96px] min-w-[96px] text-center sticky top-0 right-0 bg-slate-100 dark:bg-slate-800 z-50 px-2 py-2 font-semibold text-[11px] text-muted-foreground uppercase whitespace-nowrap border-l border-b border-slate-200 dark:border-slate-700 shadow-[-2px_0_4px_-1px_rgba(0,0,0,0.08)]">
                                                Actions
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody
                                        className={cn(
                                            "[&_tr:last-child]:border-0 divide-y",
                                            // While a row is open for editing, the other rows are dimmed and cannot be clicked
                                            isRowEditOpen &&
                                                "[&>tr:not([data-editing-row])]:pointer-events-none [&>tr:not([data-editing-row])]:opacity-40 [&>tr:not([data-editing-row])]:select-none"
                                        )}
                                    >
                                        {activeSheet.rows.length === 0 ? (
                                            <tr>
                                                <td
                                                    colSpan={activeSheet.headers.length + 2}
                                                    className="text-center py-8 text-muted-foreground text-xs"
                                                >
                                                    No data in this sheet (click &quot;Add Row&quot; to add data)
                                                </td>
                                            </tr>
                                        ) : (
                                            activeSheet.rows.map((row) => {
                                                const isEditing = editingRowIndex === row.rowIndex;
                                                const section = activeSheetSection;
                                                const isExpanded = expandedAircraftRows.has(row.rowIndex);
                                                const mappings = aircraftRowMappings[row.rowIndex] || [];

                                                if (isEditing) {
                                                    return (
                                                        <Fragment key={row.rowIndex}>
                                                            <tr
                                                                data-editing-row
                                                                className="bg-blue-50/80 dark:bg-blue-950/40 ring-1 ring-blue-500/40 transition-colors"
                                                            >
                                                                <td className="text-center text-blue-600 dark:text-blue-400 font-semibold sticky left-0 bg-blue-100 dark:bg-blue-900 z-10 font-mono text-xs px-2 py-2 border-r border-b shadow-[2px_0_4px_-1px_rgba(0,0,0,0.08)]">
                                                                    {section === 'aircraftLicense' ? (
                                                                        <div className="flex items-center justify-center gap-1">
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => toggleRowExpand(row.rowIndex)}
                                                                                className="p-1 rounded hover:bg-blue-200 dark:hover:bg-blue-800 text-blue-700 dark:text-blue-300 cursor-pointer transition-colors"
                                                                                title={isExpanded ? "Collapse combinations" : "Expand combinations"}
                                                                            >
                                                                                <ChevronRight className={cn("w-3.5 h-3.5 transition-transform duration-200", isExpanded && "rotate-90 text-blue-800 dark:text-blue-200")} />
                                                                            </button>
                                                                            <span>{row.rowIndex}</span>
                                                                        </div>
                                                                    ) : (
                                                                        row.rowIndex
                                                                    )}
                                                                </td>
                                                                {activeSheet.headers.map((header, idx) => {
                                                                    const isTruncated = isTruncatedColumn(header);
                                                                    const normH = normalizeKey(header);
                                                                    const isTitleCol =
                                                                        section === 'staffInfo' &&
                                                                        (normH === 'title' ||
                                                                            normH === 'titleen' ||
                                                                            normH === 'titleth' ||
                                                                            normH === 'titlethai');
                                                                    const isPositionCol =
                                                                        section === 'staffInfo' && POSITION_COLUMNS.includes(normH);
                                                                    const optionalMaster = section === 'staffInfo' ? optionalMasterFor(normH) : null;
                                                                    const isStationCol =
                                                                        section === 'staffInfo' && STATION_COLUMNS.includes(normH);
                                                                    const isCategoryCol =
                                                                        section === 'amelLicense' && normH === 'category';
                                                                    const isCourseCodeCol =
                                                                        section === 'trainingRecords' && normH === 'coursecode';
                                                                    const isTrainingCourseCol =
                                                                        section === 'trainingRecords' &&
                                                                        (normH === 'trainingcourse' || normH === 'coursename');
                                                                    const isValidUntilCol =
                                                                        section === 'trainingRecords' &&
                                                                        (normH === 'validuntil' || normH === 'validto');

                                                                    if (isTitleCol) {
                                                                        const currentVal = (editingRowData[header] ?? '').trim();
                                                                        const isBlank = !currentVal || currentVal === '-';
                                                                        const matchedTitleId = isBlank
                                                                            ? 0
                                                                            : resolveStaffTitleId(currentVal, staffTitles);
                                                                        const matchedTitle = matchedTitleId
                                                                            ? staffTitles.find((t) => t.id === matchedTitleId) ?? null
                                                                            : null;
                                                                        const isThaiTitleCol = normH === 'titleth' || normH === 'titlethai';
                                                                        const matchedHasDuplicateTh =
                                                                            isThaiTitleCol &&
                                                                            matchedTitle &&
                                                                            staffTitles.some(
                                                                                (o) => o.id !== matchedTitle.id && o.nameTh === matchedTitle.nameTh
                                                                            );
                                                                        const resolvedVal = matchedTitle
                                                                            ? isThaiTitleCol && !matchedHasDuplicateTh
                                                                                ? matchedTitle.nameTh
                                                                                : matchedTitle.nameEn
                                                                            : currentVal;
                                                                        const isInvalid = !isBlank && !matchedTitle;

                                                                        return (
                                                                            <td key={idx} className="text-xs px-2 py-1 border-b min-w-[140px]">
                                                                                <select
                                                                                    aria-label={header}
                                                                                    value={isBlank ? '' : resolvedVal}
                                                                                    onChange={(e) =>
                                                                                        setEditingRowData((prev) => ({
                                                                                            ...prev,
                                                                                            [header]: e.target.value,
                                                                                        }))
                                                                                    }
                                                                                    className={cn(
                                                                                        'w-full h-8 px-2 py-1 text-xs bg-background border rounded-md focus:outline-none focus:ring-2 font-normal transition-all',
                                                                                        isInvalid
                                                                                            ? 'border-red-400 dark:border-red-500 focus:ring-red-400/40 text-red-600 dark:text-red-400'
                                                                                            : 'border-blue-400 dark:border-blue-600 focus:ring-blue-400/40'
                                                                                    )}
                                                                                >
                                                                                    <option value="">-- Select Title --</option>
                                                                                    {isInvalid && (
                                                                                        <option value={currentVal} disabled>
                                                                                            {currentVal} (Invalid - please select)
                                                                                        </option>
                                                                                    )}
                                                                                    {staffTitles.map((t) => {
                                                                                        const hasDuplicateTh =
                                                                                            isThaiTitleCol &&
                                                                                            staffTitles.some(
                                                                                                (o) => o.id !== t.id && o.nameTh === t.nameTh
                                                                                            );
                                                                                        const optVal =
                                                                                            isThaiTitleCol && !hasDuplicateTh
                                                                                                ? t.nameTh
                                                                                                : t.nameEn;
                                                                                        const optLabel =
                                                                                            t.nameTh && t.nameEn
                                                                                                ? `${t.nameEn} (${t.nameTh})`
                                                                                                : t.nameEn || t.nameTh;
                                                                                        return (
                                                                                            <option key={t.id} value={optVal}>
                                                                                                {optLabel}
                                                                                            </option>
                                                                                        );
                                                                                    })}
                                                                                </select>
                                                                            </td>
                                                                        );
                                                                    }

                                                                    // ID Type, Job Grade, Career Track, Employment Status, Staff Category: optional
                                                                    if (optionalMaster) {
                                                                        const currentVal = (editingRowData[header] ?? '').trim();
                                                                        const isBlank = !currentVal || currentVal === '-';
                                                                        const matched = findMasterOption(currentVal, optionalMaster.rows);
                                                                        const isInvalid = !isBlank && !matched;

                                                                        return (
                                                                            <td key={idx} className="text-xs px-2 py-1 border-b min-w-[180px]">
                                                                                <select
                                                                                    aria-label={optionalMaster.label}
                                                                                    value={isBlank ? '' : matched ? matched.name : currentVal}
                                                                                    onChange={(e) =>
                                                                                        setEditingRowData((prev) => ({
                                                                                            ...prev,
                                                                                            [header]: e.target.value,
                                                                                        }))
                                                                                    }
                                                                                    className={cn(
                                                                                        'w-full h-8 px-2 py-1 text-xs bg-background border rounded-md focus:outline-none focus:ring-2 font-normal transition-all',
                                                                                        isInvalid
                                                                                            ? 'border-red-400 dark:border-red-500 focus:ring-red-400/40 text-red-600 dark:text-red-400'
                                                                                            : 'border-blue-400 dark:border-blue-600 focus:ring-blue-400/40'
                                                                                    )}
                                                                                >
                                                                                    <option value="">-- None --</option>
                                                                                    {isInvalid && (
                                                                                        <option value={currentVal} disabled>
                                                                                            {currentVal} (Invalid - please select)
                                                                                        </option>
                                                                                    )}
                                                                                    {optionalMaster.rows.map((pos) => (
                                                                                        <option key={pos.id} value={pos.name}>
                                                                                            {pos.name}
                                                                                        </option>
                                                                                    ))}
                                                                                </select>
                                                                            </td>
                                                                        );
                                                                    }

                                                                    if (isPositionCol) {
                                                                        const currentVal = editingRowData[header] ?? '';
                                                                        const matchedPos = findPositionMapping(
                                                                            currentVal,
                                                                            positionsList
                                                                        );
                                                                        const isInvalid = !currentVal || !matchedPos;

                                                                        return (
                                                                            <td
                                                                                key={idx}
                                                                                className={cn(
                                                                                    'text-xs px-2 py-1 border-b',
                                                                                    isTruncated
                                                                                        ? 'min-w-[200px]'
                                                                                        : 'min-w-[140px]'
                                                                                )}
                                                                            >
                                                                                <select
                                                                                    value={
                                                                                        matchedPos
                                                                                            ? matchedPos.label
                                                                                            : currentVal
                                                                                    }
                                                                                    onChange={(e) =>
                                                                                        setEditingRowData((prev) => ({
                                                                                            ...prev,
                                                                                            [header]: e.target.value,
                                                                                        }))
                                                                                    }
                                                                                    className={cn(
                                                                                        'w-full h-8 px-2 py-1 text-xs bg-background border rounded-md focus:outline-none focus:ring-2 font-normal transition-all',
                                                                                        isInvalid
                                                                                            ? 'border-red-400 dark:border-red-500 focus:ring-red-400/40 text-red-600 dark:text-red-400'
                                                                                            : 'border-blue-400 dark:border-blue-600 focus:ring-blue-400/40'
                                                                                    )}
                                                                                >
                                                                                    <option value="" disabled>
                                                                                        -- Select Position --
                                                                                    </option>
                                                                                    {currentVal && !matchedPos && (
                                                                                        <option value={currentVal} disabled>
                                                                                            {currentVal} (Invalid - please
                                                                                            select)
                                                                                        </option>
                                                                                    )}
                                                                                    {positionsList.map((pos) => (
                                                                                        <option key={pos.id} value={pos.label}>
{pos.label}
</option>
                                                                                    ))}
                                                                                </select>
                                                                            </td>
                                                                        );
                                                                    }

                                                                    if (isStationCol) {
                                                                        const currentVal = editingRowData[header] ?? '';
                                                                        const matchedStation = findMatchingOption(
                                                                            currentVal,
                                                                            stationsList
                                                                        );

                                                                        return (
                                                                            <td
                                                                                key={idx}
                                                                                className="text-xs px-2 py-1 border-b min-w-[140px]"
                                                                            >
                                                                                <select
                                                                                    value={matchedStation?.code || currentVal}
                                                                                    onChange={(e) =>
                                                                                        setEditingRowData((prev) => ({
                                                                                            ...prev,
                                                                                            [header]: e.target.value,
                                                                                        }))
                                                                                    }
                                                                                    className={cn(
                                                                                        'w-full h-8 px-2 py-1 text-xs bg-background border rounded-md focus:outline-none focus:ring-2 font-normal transition-all',
                                                                                        currentVal && !matchedStation
                                                                                            ? 'border-red-400 dark:border-red-500 focus:ring-red-400/40 text-red-600 dark:text-red-400'
                                                                                            : 'border-blue-400 dark:border-blue-600 focus:ring-blue-400/40'
                                                                                    )}
                                                                                >
                                                                                    {currentVal && !matchedStation && (
                                                                                        <option value={currentVal} disabled>
                                                                                            {currentVal} (Invalid - please
                                                                                            select)
                                                                                        </option>
                                                                                    )}
                                                                                    {stationsList.map((st) => (
                                                                                        <option key={st.id} value={st.code}>
                                                                                            {st.name ? `${st.code} - ${st.name}` : st.code}
                                                                                        </option>
                                                                                    ))}
                                                                                </select>
                                                                            </td>
                                                                        );
                                                                    }

                                                                    if (isCategoryCol) {
                                                                        const currentVal = editingRowData[header] ?? '';
                                                                        const matchedCat = findMatchingOption(
                                                                            currentVal,
                                                                            amelCategoriesList
                                                                        );
                                                                        const isInvalid = !currentVal || !matchedCat;

                                                                        return (
                                                                            <td
                                                                                key={idx}
                                                                                className={cn(
                                                                                    'text-xs px-2 py-1 border-b',
                                                                                    isTruncated
                                                                                        ? 'min-w-[200px]'
                                                                                        : 'min-w-[140px]'
                                                                                )}
                                                                            >
                                                                                <select
                                                                                    value={
                                                                                        matchedCat
                                                                                            ? matchedCat.name
                                                                                            : currentVal
                                                                                    }
                                                                                    onChange={(e) =>
                                                                                        setEditingRowData((prev) => ({
                                                                                            ...prev,
                                                                                            [header]: e.target.value,
                                                                                        }))
                                                                                    }
                                                                                    className={cn(
                                                                                        'w-full h-8 px-2 py-1 text-xs bg-background border rounded-md focus:outline-none focus:ring-2 font-normal transition-all',
                                                                                        isInvalid
                                                                                            ? 'border-red-400 dark:border-red-500 focus:ring-red-400/40 text-red-600 dark:text-red-400'
                                                                                            : 'border-blue-400 dark:border-blue-600 focus:ring-blue-400/40'
                                                                                    )}
                                                                                >
                                                                                    <option value="" disabled>
                                                                                        -- Select Category --
                                                                                    </option>
                                                                                    {currentVal && !matchedCat && (
                                                                                        <option value={currentVal} disabled>
                                                                                            {currentVal} (Invalid - please
                                                                                            select)
                                                                                        </option>
                                                                                    )}
                                                                                    {amelCategoriesList.map((cat) => (
                                                                                        <option key={cat.id} value={cat.name}>
                                                                                            {formatAmelCategoryLabel(cat)}
                                                                                        </option>
                                                                                    ))}
                                                                                </select>
                                                                            </td>
                                                                        );
                                                                    }

                                                                    if (isCourseCodeCol) {
                                                                        const currentVal = editingRowData[header] ?? '';
                                                                        const matchedCourse = findMatchingCourse(
                                                                            currentVal,
                                                                            coursesList
                                                                        );
                                                                        const isInvalid = !currentVal || !matchedCourse;

                                                                        return (
                                                                            <td
                                                                                key={idx}
                                                                                className={cn(
                                                                                    'text-xs px-2 py-1 border-b',
                                                                                    isTruncated
                                                                                        ? 'min-w-[240px]'
                                                                                        : 'min-w-[160px]'
                                                                                )}
                                                                            >
                                                                                <select
                                                                                    value={
                                                                                        matchedCourse
                                                                                            ? matchedCourse.courseCode
                                                                                            : currentVal
                                                                                    }
                                                                                    onChange={(e) => {
                                                                                        const selectedCode = e.target.value;
                                                                                        const matched = coursesList.find(
                                                                                            (c) => c.courseCode === selectedCode
                                                                                        );
                                                                                        const tcHeader = activeSheet.headers.find((h) => {
                                                                                            const nh = normalizeKey(h);
                                                                                            return nh === 'trainingcourse' || nh === 'coursename';
                                                                                        });
                                                                                        setEditingRowData((prev) => ({
                                                                                            ...prev,
                                                                                            [header]: selectedCode,
                                                                                            ...(matched && tcHeader
                                                                                                ? { [tcHeader]: matched.courseName }
                                                                                                : {}),
                                                                                        }));
                                                                                    }}
                                                                                    className={cn(
                                                                                        'w-full h-8 px-2 py-1 text-xs bg-background border rounded-md focus:outline-none focus:ring-2 font-normal transition-all',
                                                                                        isInvalid
                                                                                            ? 'border-red-400 dark:border-red-500 focus:ring-red-400/40 text-red-600 dark:text-red-400'
                                                                                            : 'border-blue-400 dark:border-blue-600 focus:ring-blue-400/40'
                                                                                    )}
                                                                                >
                                                                                    <option value="" disabled>
                                                                                        -- Select Course Code --
                                                                                    </option>
                                                                                    {currentVal && !matchedCourse && (
                                                                                        <option value={currentVal} disabled>
                                                                                            {currentVal} (Invalid - please
                                                                                            select)
                                                                                        </option>
                                                                                    )}
                                                                                    {coursesList.map((c) => (
                                                                                        <option
                                                                                            key={c.id}
                                                                                            value={c.courseCode}
                                                                                        >
                                                                                            {c.courseCode} — {c.courseName}
                                                                                        </option>
                                                                                    ))}
                                                                                </select>
                                                                            </td>
                                                                        );
                                                                    }

                                                                    if (isValidUntilCol) {
                                                                        const rawVal = editingRowData[header] ?? '';
                                                                        const isNever = rawVal.trim().toLowerCase() === 'never';

                                                                        return (
                                                                            <td
                                                                                key={idx}
                                                                                className={cn(
                                                                                    'text-xs px-2 py-1 border-b min-w-[210px]'
                                                                                )}
                                                                            >
                                                                                <div className="flex items-center gap-1.5">
                                                                                    <select
                                                                                        value={isNever ? 'Never' : 'date'}
                                                                                        onChange={(e) => {
                                                                                            if (e.target.value === 'Never') {
                                                                                                setEditingRowData((prev) => ({
                                                                                                    ...prev,
                                                                                                    [header]: 'Never',
                                                                                                }));
                                                                                            } else {
                                                                                                setEditingRowData((prev) => ({
                                                                                                    ...prev,
                                                                                                    [header]:
                                                                                                        prev[header]?.trim().toLowerCase() === 'never'
                                                                                                            ? ''
                                                                                                            : prev[header] || '',
                                                                                                }));
                                                                                            }
                                                                                        }}
                                                                                        className="h-8 px-2 text-xs bg-background border border-blue-400 dark:border-blue-600 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-400/40 shrink-0 font-medium cursor-pointer"
                                                                                    >
                                                                                        <option value="Never">Never</option>
                                                                                        <option value="date">Date</option>
                                                                                    </select>

                                                                                    {isNever ? (
                                                                                        <span className="flex-1 h-8 flex items-center px-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-md whitespace-nowrap">
                                                                                            Never Expires
                                                                                        </span>
                                                                                    ) : (
                                                                                        <input
                                                                                            type="text"
                                                                                            value={editingRowData[header] ?? ''}
                                                                                            onChange={(e) =>
                                                                                                setEditingRowData((prev) => ({
                                                                                                    ...prev,
                                                                                                    [header]: e.target.value,
                                                                                                }))
                                                                                            }
                                                                                            onKeyDown={(e) => {
                                                                                                if (e.key === 'Enter') saveEditRow();
                                                                                                if (e.key === 'Escape') cancelEditRow();
                                                                                            }}
                                                                                            placeholder="DD/MM/YYYY"
                                                                                            className="flex-1 h-8 px-2.5 py-1 text-xs bg-background border border-blue-400 dark:border-blue-600 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-400/40 font-normal transition-all"
                                                                                        />
                                                                                    )}
                                                                                </div>
                                                                            </td>
                                                                        );
                                                                    }

                                                                    return (
                                                                        <td
                                                                            key={idx}
                                                                            className={cn(
                                                                                'text-xs px-2 py-1 border-b',
                                                                                isTruncated
                                                                                    ? 'min-w-[200px]'
                                                                                    : 'min-w-[140px]'
                                                                            )}
                                                                        >
                                                                            <input
                                                                                type="text"
                                                                                value={editingRowData[header] ?? ''}
                                                                                onChange={(e) => {
                                                                                    const newVal = e.target.value;
                                                                                    if (isTrainingCourseCol) {
                                                                                        const matched = findMatchingCourse(newVal, coursesList);
                                                                                        const ccHeader = activeSheet.headers.find(
                                                                                            (h) => normalizeKey(h) === 'coursecode'
                                                                                        );
                                                                                        setEditingRowData((prev) => ({
                                                                                            ...prev,
                                                                                            [header]: newVal,
                                                                                            ...(matched && ccHeader
                                                                                                ? { [ccHeader]: matched.courseCode }
                                                                                                : {}),
                                                                                        }));
                                                                                    } else {
                                                                                        setEditingRowData((prev) => ({
                                                                                            ...prev,
                                                                                            [header]: newVal,
                                                                                        }));
                                                                                    }
                                                                                }}
                                                                                onKeyDown={(e) => {
                                                                                    if (e.key === 'Enter') saveEditRow();
                                                                                    if (e.key === 'Escape') cancelEditRow();
                                                                                }}
                                                                                placeholder={header}
                                                                                className="w-full h-8 px-2.5 py-1 text-xs bg-background border border-blue-400 dark:border-blue-600 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-400/40 font-normal transition-all"
                                                                            />
                                                                        </td>
                                                                    );
                                                                })}
                                                                <td className="w-[96px] min-w-[96px] text-center sticky right-0 bg-blue-100 dark:bg-blue-900 z-10 px-2 py-1.5 border-l border-b whitespace-nowrap shadow-[-2px_0_4px_-1px_rgba(0,0,0,0.08)]">
                                                                    <div className="flex items-center justify-center gap-1">
                                                                        <button
                                                                            type="button"
                                                                            onClick={saveEditRow}
                                                                            className="inline-flex items-center justify-center w-7 h-7 rounded text-emerald-600 hover:bg-emerald-200/60 dark:hover:bg-emerald-950/60 cursor-pointer transition-colors"
                                                                            title="Save (Enter)"
                                                                        >
                                                                            <Check className="w-4 h-4" />
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            onClick={cancelEditRow}
                                                                            className="inline-flex items-center justify-center w-7 h-7 rounded text-slate-500 hover:bg-slate-200/60 dark:hover:bg-slate-800/60 cursor-pointer transition-colors"
                                                                            title="Cancel (Esc)"
                                                                        >
                                                                            <X className="w-4 h-4" />
                                                                        </button>
                                                                    </div>
                                                                </td>
                                                            </tr>
                                                            {section === 'aircraftLicense' && isExpanded && renderExpandedAircraftRow(row, mappings, true)}
                                                        </Fragment>
                                                    );
                                                }

                                                const serverMessages = serverRowErrorsBySheet
                                                    .get(activeSheet.name)
                                                    ?.get(row.rowIndex);
                                                return (
                                                    <Fragment key={row.rowIndex}>
                                                        <tr
                                                            className={cn(
                                                                "group/row transition-colors",
                                                                isExpanded
                                                                    ? "bg-blue-50/40 dark:bg-blue-950/20"
                                                                    : serverMessages
                                                                        ? "bg-red-50/60 dark:bg-red-950/20 hover:bg-red-50"
                                                                        : "hover:bg-muted/40"
                                                            )}
                                                            title={serverMessages ? serverMessages.join('\n') : undefined}
                                                            onDoubleClick={() => {
                                                                if (section === 'aircraftLicense') {
                                                                    toggleRowExpand(row.rowIndex);
                                                                } else {
                                                                    startEditRow(row);
                                                                }
                                                            }}
                                                        >
                                                            <td className={cn(
                                                                "text-center sticky left-0 z-10 font-mono text-xs px-2 py-1.5 border-r border-b transition-colors shadow-[2px_0_4px_-1px_rgba(0,0,0,0.08)]",
                                                                isExpanded
                                                                    ? "bg-blue-100/60 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 font-semibold"
                                                                    : serverMessages
                                                                        ? "bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300 font-semibold border-l-2 border-l-red-500"
                                                                        : "text-muted-foreground bg-white dark:bg-slate-900 group-hover/row:bg-slate-100 dark:group-hover/row:bg-slate-800"
                                                            )}>
                                                                {section === 'aircraftLicense' ? (
                                                                    <div className="flex items-center justify-center gap-1">
                                                                        <button
                                                                            type="button"
                                                                            onClick={(e) => {
                                                                                e.stopPropagation();
                                                                                toggleRowExpand(row.rowIndex);
                                                                            }}
                                                                            className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 hover:text-foreground cursor-pointer transition-colors"
                                                                            title={isExpanded ? "Collapse combinations" : "Expand combinations"}
                                                                        >
                                                                            <ChevronRight className={cn("w-3.5 h-3.5 transition-transform duration-200", isExpanded && "rotate-90 text-blue-600 dark:text-blue-400")} />
                                                                        </button>
                                                                        <span>{row.rowIndex}</span>
                                                                    </div>
                                                                ) : (
                                                                    row.rowIndex
                                                                )}
                                                            </td>
                                                            {activeSheet.headers.map((header, idx) => {
                                                                const isTruncated = isTruncatedColumn(header);
                                                                const rawVal = row.data[header];
                                                                const normH = normalizeKey(header);
                                                                const isPositionCol =
                                                                    section === 'staffInfo' && POSITION_COLUMNS.includes(normH);
                                                                const optionalMaster = section === 'staffInfo' ? optionalMasterFor(normH) : null;
                                                                const isCategoryCol =
                                                                    section === 'amelLicense' && normH === 'category';
                                                                const isCourseCodeCol =
                                                                    section === 'trainingRecords' && normH === 'coursecode';
                                                                const isTrainingCourseCol =
                                                                    section === 'trainingRecords' &&
                                                                    (normH === 'trainingcourse' || normH === 'coursename');
                                                                const isValidUntilCol =
                                                                    section === 'trainingRecords' &&
                                                                    (normH === 'validuntil' || normH === 'validto');
                                                                const isUnknownEmployeeCell =
                                                                    normH === 'employeeid' &&
                                                                    (unknownEmployeeRowsBySheet
                                                                        .get(activeSheet.name)
                                                                        ?.has(row.rowIndex) ?? false);

                                                                const mismatchedNameColumn =
                                                                    normH === 'fullnamethai' || normH === 'fullnameth'
                                                                        ? ('fullNameTh' as const)
                                                                        : normH === 'fullnameenglish' || normH === 'fullnameen'
                                                                            ? ('fullNameEn' as const)
                                                                            : null;
                                                                const nameMismatch = mismatchedNameColumn
                                                                    ? nameMismatchIssues.find(
                                                                        (issue) =>
                                                                            issue.sheetName === activeSheet.name &&
                                                                            issue.rowIndex === row.rowIndex &&
                                                                            issue.column === mismatchedNameColumn
                                                                    )
                                                                    : undefined;

                                                                if (nameMismatch) {
                                                                    return (
                                                                        <td
                                                                            key={idx}
                                                                            className="text-xs px-3 py-1.5 border-b whitespace-nowrap"
                                                                        >
                                                                            <Tooltip>
                                                                                <TooltipTrigger asChild>
                                                                                    <span
                                                                                        onClick={() => startEditRow(row)}
                                                                                        className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-medium bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-400 border border-red-200 dark:border-red-800 cursor-pointer hover:bg-red-100 transition-colors"
                                                                                    >
                                                                                        <AlertTriangle className="w-3.5 h-3.5 text-red-500 shrink-0" />
                                                                                        <span className="max-w-[200px] truncate">{rawVal || '-'}</span>
                                                                                    </span>
                                                                                </TooltipTrigger>
                                                                                <TooltipContent
                                                                                    side="top"
                                                                                    className="z-[9999] max-w-sm text-xs bg-slate-900 text-slate-50 dark:bg-slate-800 dark:text-slate-100 px-2.5 py-1.5 rounded shadow-md"
                                                                                >
                                                                                    {`Employee ID "${nameMismatch.employeeId}" is on file as "${nameMismatch.expected}". Correct the name, or check that this row belongs to the right person.`}
                                                                                </TooltipContent>
                                                                            </Tooltip>
                                                                        </td>
                                                                    );
                                                                }

                                                                if (isUnknownEmployeeCell) {
                                                                    return (
                                                                        <td
                                                                            key={idx}
                                                                            className="text-xs px-3 py-1.5 border-b whitespace-nowrap"
                                                                        >
                                                                            <Tooltip>
                                                                                <TooltipTrigger asChild>
                                                                                    <span
                                                                                        onClick={() => startEditRow(row)}
                                                                                        className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-medium bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-400 border border-red-200 dark:border-red-800 cursor-pointer hover:bg-red-100 transition-colors"
                                                                                    >
                                                                                        <AlertTriangle className="w-3.5 h-3.5 text-red-500 shrink-0" />
                                                                                        <span className="max-w-[160px] truncate">{rawVal || '-'}</span>
                                                                                    </span>
                                                                                </TooltipTrigger>
                                                                                <TooltipContent
                                                                                    side="top"
                                                                                    className="z-[9999] max-w-sm text-xs bg-slate-900 text-slate-50 dark:bg-slate-800 dark:text-slate-100 px-2.5 py-1.5 rounded shadow-md"
                                                                                >
                                                                                    {`Employee ID "${rawVal}" is not in the Staff Info tab and was not found in the system. Add the staff to Staff Info, or correct this Employee ID.`}
                                                                                </TooltipContent>
                                                                            </Tooltip>
                                                                        </td>
                                                                    );
                                                                }

                                                                if (optionalMaster) {
                                                                    const val = (rawVal ?? '').trim();
                                                                    const isBlank = !val || val === '-';
                                                                    const matched = findMasterOption(val, optionalMaster.rows);
                                                                    return (
                                                                        <td key={idx} className="text-xs px-3 py-1.5 border-b whitespace-nowrap max-w-[220px]">
                                                                            {isBlank ? (
                                                                                <span className="text-muted-foreground">-</span>
                                                                            ) : matched ? (
                                                                                <span className="block max-w-[220px] truncate" title={matched.name}>
                                                                                    {matched.name}
                                                                                </span>
                                                                            ) : (
                                                                                <span
                                                                                    onClick={() => startEditRow(row)}
                                                                                    title={`Invalid ${optionalMaster.label}: "${val}" not found in master data. Click to select.`}
                                                                                    className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-medium bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-400 border border-red-200 dark:border-red-800 cursor-pointer hover:bg-red-100 transition-colors"
                                                                                >
                                                                                    <AlertTriangle className="w-3.5 h-3.5 text-red-500 shrink-0" />
                                                                                    <span className="max-w-[180px] truncate">{val}</span>
                                                                                </span>
                                                                            )}
                                                                        </td>
                                                                    );
                                                                }

                                                                if (isPositionCol) {
                                                                    const matchedPos = findPositionMapping(
                                                                        rawVal,
                                                                        positionsList
                                                                    );
                                                                    const isInvalid = !rawVal || !matchedPos;

                                                                    if (isInvalid) {
                                                                        return (
                                                                            <td
                                                                                key={idx}
                                                                                className="text-xs px-3 py-1.5 border-b whitespace-nowrap"
                                                                            >
                                                                                <Tooltip>
                                                                                    <TooltipTrigger asChild>
                                                                                        <span
                                                                                            onClick={() => startEditRow(row)}
                                                                                            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-medium bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-400 border border-red-200 dark:border-red-800 cursor-pointer hover:bg-red-100 transition-colors"
                                                                                        >
                                                                                            <AlertTriangle className="w-3.5 h-3.5 text-red-500 shrink-0" />
                                                                                            <span className="max-w-[180px] truncate">
                                                                                                {rawVal || 'Missing Position'}
                                                                                            </span>
                                                                                        </span>
                                                                                    </TooltipTrigger>
                                                                                    <TooltipContent
                                                                                        side="top"
                                                                                        className="z-[9999] max-w-sm text-xs bg-slate-900 text-slate-50 dark:bg-slate-800 dark:text-slate-100 px-2.5 py-1.5 rounded shadow-md"
                                                                                    >
                                                                                        {rawVal
                                                                                            ? `Invalid Position: "${rawVal}" does not match one position in the Organization Chart. Click to select the right one.`
                                                                                            : 'Position is required. Click to select.'}
                                                                                    </TooltipContent>
                                                                                </Tooltip>
                                                                            </td>
                                                                        );
                                                                    }

                                                                    const displayVal = matchedPos.label;

                                                                    return (
                                                                        <td
                                                                            key={idx}
                                                                            className="text-xs px-3 py-1.5 border-b max-w-[220px] whitespace-nowrap"
                                                                        >
                                                                            <Tooltip>
                                                                                <TooltipTrigger asChild>
                                                                                    <span className="cursor-default block max-w-[220px] truncate">
                                                                                        {displayVal}
                                                                                    </span>
                                                                                </TooltipTrigger>
                                                                                <TooltipContent
                                                                                    side="top"
                                                                                    className="z-[9999] max-w-sm text-xs bg-slate-900 text-slate-50 dark:bg-slate-800 dark:text-slate-100 px-2.5 py-1.5 rounded shadow-md"
                                                                                >
                                                                                    {displayVal}
                                                                                </TooltipContent>
                                                                            </Tooltip>
                                                                        </td>
                                                                    );
                                                                }

                                                                if (isCategoryCol) {
                                                                    const matchedCat = findMatchingOption(
                                                                        rawVal,
                                                                        amelCategoriesList
                                                                    );
                                                                    const isInvalid = !rawVal || !matchedCat;

                                                                    if (isInvalid) {
                                                                        return (
                                                                            <td
                                                                                key={idx}
                                                                                className="text-xs px-3 py-1.5 border-b whitespace-nowrap"
                                                                            >
                                                                                <Tooltip>
                                                                                    <TooltipTrigger asChild>
                                                                                        <span
                                                                                            onClick={() => startEditRow(row)}
                                                                                            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-medium bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-400 border border-red-200 dark:border-red-800 cursor-pointer hover:bg-red-100 transition-colors"
                                                                                        >
                                                                                            <AlertTriangle className="w-3.5 h-3.5 text-red-500 shrink-0" />
                                                                                            <span className="max-w-[180px] truncate">
                                                                                                {rawVal || 'Missing Category'}
                                                                                            </span>
                                                                                        </span>
                                                                                    </TooltipTrigger>
                                                                                    <TooltipContent
                                                                                        side="top"
                                                                                        className="z-[9999] max-w-sm text-xs bg-slate-900 text-slate-50 dark:bg-slate-800 dark:text-slate-100 px-2.5 py-1.5 rounded shadow-md"
                                                                                    >
                                                                                        {rawVal
                                                                                            ? `Invalid Category: "${rawVal}" not found in master AMEL categories. Click to select a valid category.`
                                                                                            : 'Category is required. Click to select.'}
                                                                                    </TooltipContent>
                                                                                </Tooltip>
                                                                            </td>
                                                                        );
                                                                    }

                                                                    const displayVal = matchedCat
                                                                        ? formatAmelCategoryLabel(matchedCat)
                                                                        : rawVal;

                                                                    return (
                                                                        <td
                                                                            key={idx}
                                                                            className="text-xs px-3 py-1.5 border-b max-w-[220px] whitespace-nowrap"
                                                                        >
                                                                            <Tooltip>
                                                                                <TooltipTrigger asChild>
                                                                                    <span className="cursor-default block max-w-[220px] truncate">
                                                                                        {displayVal}
                                                                                    </span>
                                                                                </TooltipTrigger>
                                                                                <TooltipContent
                                                                                    side="top"
                                                                                    className="z-[9999] max-w-sm text-xs bg-slate-900 text-slate-50 dark:bg-slate-800 dark:text-slate-100 px-2.5 py-1.5 rounded shadow-md"
                                                                                >
                                                                                    {displayVal}
                                                                                </TooltipContent>
                                                                            </Tooltip>
                                                                        </td>
                                                                    );
                                                                }

                                                                if (isCourseCodeCol) {
                                                                    const matchedCourse = findMatchingCourse(
                                                                        rawVal,
                                                                        coursesList
                                                                    );
                                                                    const isInvalid = !rawVal || !matchedCourse;

                                                                    if (isInvalid) {
                                                                        return (
                                                                            <td
                                                                                key={idx}
                                                                                className="text-xs px-3 py-1.5 border-b whitespace-nowrap"
                                                                            >
                                                                                <Tooltip>
                                                                                    <TooltipTrigger asChild>
                                                                                        <span
                                                                                            onClick={() => startEditRow(row)}
                                                                                            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-medium bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-400 border border-red-200 dark:border-red-800 cursor-pointer hover:bg-red-100 transition-colors"
                                                                                        >
                                                                                            <AlertTriangle className="w-3.5 h-3.5 text-red-500 shrink-0" />
                                                                                            <span className="max-w-[200px] truncate">
                                                                                                {rawVal || 'Missing Course Code'}
                                                                                            </span>
                                                                                        </span>
                                                                                    </TooltipTrigger>
                                                                                    <TooltipContent
                                                                                        side="top"
                                                                                        className="z-[9999] max-w-sm text-xs bg-slate-900 text-slate-50 dark:bg-slate-800 dark:text-slate-100 px-2.5 py-1.5 rounded shadow-md"
                                                                                    >
                                                                                        {rawVal
                                                                                            ? `Invalid Course Code: "${rawVal}" not found in master courses. Click to select a valid course.`
                                                                                            : 'Course Code is required. Click to select.'}
                                                                                    </TooltipContent>
                                                                                </Tooltip>
                                                                            </td>
                                                                        );
                                                                    }

                                                                    const displayVal = matchedCourse
                                                                        ? matchedCourse.courseCode
                                                                        : rawVal;
                                                                    const fullTooltip = matchedCourse
                                                                        ? `${matchedCourse.courseCode} — ${matchedCourse.courseName}`
                                                                        : rawVal;

                                                                    return (
                                                                        <td
                                                                            key={idx}
                                                                            className="text-xs px-3 py-1.5 border-b max-w-[260px] whitespace-nowrap"
                                                                        >
                                                                            <Tooltip>
                                                                                <TooltipTrigger asChild>
                                                                                    <span className="cursor-default block max-w-[260px] truncate font-medium">
                                                                                        {displayVal}
                                                                                    </span>
                                                                                </TooltipTrigger>
                                                                                <TooltipContent
                                                                                    side="top"
                                                                                    className="z-[9999] max-w-sm text-xs bg-slate-900 text-slate-50 dark:bg-slate-800 dark:text-slate-100 px-2.5 py-1.5 rounded shadow-md"
                                                                                >
                                                                                    {fullTooltip}
                                                                                </TooltipContent>
                                                                            </Tooltip>
                                                                        </td>
                                                                    );
                                                                }

                                                                if (isValidUntilCol) {
                                                                    const isNever =
                                                                        rawVal &&
                                                                        (rawVal.trim().toLowerCase() === 'never' ||
                                                                            rawVal.trim().toLowerCase() === 'never expire');
                                                                    if (isNever) {
                                                                        return (
                                                                            <td
                                                                                key={idx}
                                                                                className="text-xs px-3 py-1.5 border-b whitespace-nowrap"
                                                                            >
                                                                                <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                                                                                    Never
                                                                                </span>
                                                                            </td>
                                                                        );
                                                                    }

                                                                    const formattedDate = formatExcelDate(rawVal, true);
                                                                    const displayDate = formattedDate || rawVal || '-';

                                                                    return (
                                                                        <td
                                                                            key={idx}
                                                                            className="text-xs px-3 py-1.5 border-b whitespace-nowrap"
                                                                        >
                                                                            <span className="cursor-default">
                                                                                {displayDate}
                                                                            </span>
                                                                        </td>
                                                                    );
                                                                }

                                                                if (section === 'aircraftLicense' && normH === 'aircraftlicense') {
                                                                    const rowMappings = aircraftRowMappings[row.rowIndex] || [];
                                                                    const unmatchedCount = rowMappings.filter((m) => !m.combinationId).length;
                                                                    const hasUnmatched = unmatchedCount > 0;

                                                                    const originalRaw = aircraftOriginalRawMap[row.rowIndex] || rawVal || '';
                                                                    const displayAircraftLicense = computeRowAircraftLicenseDisplay(
                                                                        rowMappings,
                                                                        combinationsList,
                                                                        originalRaw || '-'
                                                                    );

                                                                    return (
                                                                        <td
                                                                            key={idx}
                                                                            className="text-xs px-3 py-1.5 border-b min-w-[240px]"
                                                                        >
                                                                            <div className="flex flex-col gap-1 items-start">
                                                                                <span className="font-medium text-foreground">
                                                                                    {displayAircraftLicense}
                                                                                </span>
                                                                                {rowMappings.length > 0 ? (
                                                                                    <button
                                                                                        type="button"
                                                                                        onClick={(e) => {
                                                                                            e.stopPropagation();
                                                                                            toggleRowExpand(row.rowIndex);
                                                                                        }}
                                                                                        className={cn(
                                                                                            "inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-semibold border transition-colors cursor-pointer",
                                                                                            hasUnmatched
                                                                                                ? "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300 border-red-300 hover:bg-red-100"
                                                                                                : "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 border-emerald-300 hover:bg-emerald-100"
                                                                                        )}
                                                                                        title="Click to toggle expanded combination records"
                                                                                    >
                                                                                        {hasUnmatched ? (
                                                                                            <AlertCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                                                                                        ) : (
                                                                                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                                                                        )}
                                                                                        <span>
                                                                                            {rowMappings.length} {rowMappings.length === 1 ? 'combination' : 'combinations'}
                                                                                            {hasUnmatched ? ` (${unmatchedCount} unmapped — Error)` : ' (all mapped)'}
                                                                                        </span>
                                                                                        <ChevronDown className={cn("w-3.5 h-3.5 transition-transform duration-200", hasUnmatched ? "text-red-600" : "text-muted-foreground", isExpanded && "rotate-180")} />
                                                                                    </button>
                                                                                ) : (
                                                                                    <button
                                                                                        type="button"
                                                                                        onClick={(e) => {
                                                                                            e.stopPropagation();
                                                                                            handleAddSplitItem(row.rowIndex);
                                                                                        }}
                                                                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium bg-red-50 text-red-700 border border-red-200 hover:bg-red-100 cursor-pointer"
                                                                                    >
                                                                                        <AlertCircle className="w-3 h-3 text-red-500" />
                                                                                        <span>No combinations — Click to add</span>
                                                                                    </button>
                                                                                )}
                                                                            </div>
                                                                        </td>
                                                                    );
                                                                }

                                                                const val = rawVal || '-';
                                                                const hasTooltip = Boolean(
                                                                    rawVal && rawVal.trim() !== '' && rawVal !== '-'
                                                                );

                                                                return (
                                                                    <td
                                                                        key={idx}
                                                                        className={cn(
                                                                            'text-xs px-3 py-1.5 border-b',
                                                                            isTruncated
                                                                                ? 'max-w-[220px] whitespace-nowrap'
                                                                                : 'whitespace-nowrap'
                                                                        )}
                                                                    >
                                                                        {hasTooltip ? (
                                                                            <Tooltip>
                                                                                <TooltipTrigger asChild>
                                                                                    <span
                                                                                        className={cn(
                                                                                            'cursor-default',
                                                                                            isTruncated &&
                                                                                            'block max-w-[220px] truncate'
                                                                                        )}
                                                                                    >
                                                                                        {val}
                                                                                    </span>
                                                                                </TooltipTrigger>
                                                                                <TooltipContent
                                                                                    side="top"
                                                                                    className="z-[9999] max-w-sm text-xs font-normal bg-slate-900 text-slate-50 dark:bg-slate-800 dark:text-slate-100 shadow-md px-2.5 py-1.5 rounded"
                                                                                >
                                                                                    {val}
                                                                                </TooltipContent>
                                                                            </Tooltip>
                                                                        ) : (
                                                                            <span
                                                                                className={cn(
                                                                                    isTruncated &&
                                                                                    'block max-w-[220px] truncate'
                                                                                )}
                                                                            >
                                                                                {val}
                                                                            </span>
                                                                        )}
                                                                    </td>
                                                                );
                                                            })}
                                                            <td className="w-[96px] min-w-[96px] text-center sticky right-0 bg-white dark:bg-slate-900 group-hover/row:bg-slate-100 dark:group-hover/row:bg-slate-800 z-10 px-2 py-1.5 border-l border-b transition-colors whitespace-nowrap shadow-[-2px_0_4px_-1px_rgba(0,0,0,0.08)]">
                                                                <div className="flex items-center justify-center gap-1 opacity-70 group-hover/row:opacity-100 transition-opacity">
                                                                    <button
                                                                        type="button"
                                                                        onClick={(e) => {
                                                                            e.stopPropagation();
                                                                            startEditRow(row);
                                                                        }}
                                                                        className="inline-flex items-center justify-center w-7 h-7 rounded text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/60 cursor-pointer transition-colors"
                                                                        title="Edit row (or double-click)"
                                                                    >
                                                                        <Pencil className="w-3.5 h-3.5" />
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        onClick={(e) => {
                                                                            e.stopPropagation();
                                                                            deleteRow(row.rowIndex);
                                                                        }}
                                                                        className="inline-flex items-center justify-center w-7 h-7 rounded text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/60 cursor-pointer transition-colors"
                                                                        title="Delete row"
                                                                    >
                                                                        <Trash2 className="w-3.5 h-3.5" />
                                                                    </button>
                                                                </div>
                                                            </td>
                                                        </tr>
                                                        {section === 'aircraftLicense' && isExpanded && renderExpandedAircraftRow(row, mappings, false)}
                                                    </Fragment>
                                                );
                                            })
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </TooltipProvider>
                    </>
                )}

                {/* Import Result */}
                {importResult && (() => {
                    const COUNT_COLUMNS: ReadonlyArray<[keyof ImportStaffCounts, string]> = [
                        ['amelLicense', 'AMEL License'],
                        ['aircraftLicense', 'Aircraft License'],
                        ['previousTraining', 'Previous Training'],
                        ['trainingRecords', 'Training Records'],
                        ['workExperience', 'Work Experience'],
                        ['education', 'Education'],
                    ];
                    const staff = importResult.staff;
                    const ok = staff.filter((st) => !st.isError);
                    const hasFailures = importResult.failedCount > 0;

                    // Sent totals cover only staff that went in, so a failed staff member does not read as a shortfall.
                    const sentFor = (employeeId: string) => importSent.get(normalizeEmployeeId(employeeId));
                    const sentTotals = Object.fromEntries(
                        COUNT_COLUMNS.map(([key]) => [
                            key,
                            ok.reduce((sum, st) => sum + (sentFor(st.employeeId)?.counts[key] ?? 0), 0),
                        ])
                    ) as Record<keyof ImportStaffCounts, number>;
                    const canCompare = ok.length > 0 && ok.every((st) => sentFor(st.employeeId));

                    const title = hasFailures
                        ? `Import completed with ${importResult.failedCount} failed staff`
                        : staff.length === 1
                            ? staff[0].isNewStaff
                                ? 'New staff created successfully'
                                : 'Staff updated successfully'
                            : staff.length > 1
                                ? `${staff.length} staff imported successfully`
                                : 'Import completed successfully';

                    const stats: Array<[string, number, string]> = [
                        ['Staff', staff.length, 'text-foreground'],
                        ['New', importResult.newCount, 'text-emerald-600 dark:text-emerald-400'],
                        ['Updated', importResult.updatedCount, 'text-blue-600 dark:text-blue-400'],
                        ['Failed', importResult.failedCount, importResult.failedCount > 0 ? 'text-red-600 dark:text-red-400' : 'text-muted-foreground'],
                    ];

                    const renderCount = (imported: number | undefined, sent: number | undefined, compare: boolean) => {
                        if (imported === undefined) return <span className="text-muted-foreground">-</span>;
                        const short = compare && sent !== undefined && imported < sent;
                        return (
                            <span
                                className={cn(short && 'text-amber-600 dark:text-amber-400 font-semibold')}
                                title={short ? `${sent - imported} of ${sent} row(s) sent were not saved` : undefined}
                            >
                                {imported}
                                {compare && sent !== undefined && (
                                    <span className={cn('font-normal', short ? '' : 'text-muted-foreground')}> / {sent}</span>
                                )}
                            </span>
                        );
                    };

                    const warnings = [...mappingWarnings, ...importResult.warnings];
                    const shortfall =
                        canCompare &&
                        importResult.counts !== null &&
                        COUNT_COLUMNS.some(([key]) => (importResult.counts?.[key] ?? 0) < sentTotals[key]);

                    return (
                        <div className="flex-1 overflow-auto space-y-4 py-2">
                            {/* Headline */}
                            <div
                                className={cn(
                                    'flex flex-wrap items-center gap-4 rounded-lg border p-4',
                                    hasFailures
                                        ? 'border-amber-200 bg-amber-50 dark:bg-amber-950/30'
                                        : 'border-emerald-200 bg-emerald-50 dark:bg-emerald-950/30'
                                )}
                            >
                                {hasFailures ? (
                                    <AlertTriangle className="w-8 h-8 text-amber-600 shrink-0" />
                                ) : (
                                    <CheckCircle2 className="w-8 h-8 text-emerald-600 shrink-0" />
                                )}
                                <div className="flex-1 min-w-[200px]">
                                    <p
                                        className={cn(
                                            'font-medium',
                                            hasFailures ? 'text-amber-800 dark:text-amber-200' : 'text-emerald-800 dark:text-emerald-200'
                                        )}
                                    >
                                        {title}
                                    </p>
                                    {staff.length === 1 && (
                                        <p className="text-sm text-muted-foreground">
                                            {[
                                                staff[0].employeeId && `Employee ID ${staff[0].employeeId}`,
                                                staff[0].name || sentFor(staff[0].employeeId)?.name,
                                                staff[0].staffId !== null && `Staff ID ${staff[0].staffId}`,
                                            ].filter(Boolean).join(' · ')}
                                        </p>
                                    )}
                                </div>
                                {staff.length > 1 && (
                                    <div className="flex gap-5">
                                        {stats.map(([label, value, color]) => (
                                            <div key={label} className="text-center">
                                                <p className={cn('text-xl font-bold leading-none', color)}>{value}</p>
                                                <p className="text-[11px] text-muted-foreground mt-1">{label}</p>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* Records saved, all staff together */}
                            {importResult.counts && (
                                <div>
                                    <p className="text-xs font-medium text-muted-foreground mb-2">
                                        Records saved{canCompare ? ' (saved / sent)' : ''}
                                    </p>
                                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                                        {COUNT_COLUMNS.map(([key, label]) => {
                                            const saved = importResult.counts?.[key] ?? 0;
                                            const sent = sentTotals[key];
                                            const short = canCompare && saved < sent;
                                            return (
                                                <div
                                                    key={key}
                                                    className={cn(
                                                        'rounded-lg border p-3 text-center',
                                                        short
                                                            ? 'border-amber-300 bg-amber-50 dark:bg-amber-950/20'
                                                            : 'bg-muted/40'
                                                    )}
                                                >
                                                    <p className={cn('text-2xl font-bold', short && 'text-amber-600 dark:text-amber-400')}>
                                                        {saved}
                                                        {canCompare && (
                                                            <span className="text-sm font-normal text-muted-foreground"> / {sent}</span>
                                                        )}
                                                    </p>
                                                    <p className="text-xs text-muted-foreground">{label}</p>
                                                </div>
                                            );
                                        })}
                                    </div>
                                    {shortfall && (
                                        <p className="mt-2 text-xs text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                            Some rows that were sent were not saved. Check the highlighted sections.
                                        </p>
                                    )}
                                </div>
                            )}

                            {/* Per staff breakdown */}
                            {(staff.length > 1 || hasFailures) && (
                                <div className="rounded-lg border overflow-auto max-h-72">
                                    <table className="w-full text-xs">
                                        <thead className="sticky top-0 bg-slate-100 dark:bg-slate-800 text-muted-foreground uppercase text-[11px]">
                                            <tr>
                                                <th className="px-3 py-2 text-left font-semibold whitespace-nowrap">Employee ID</th>
                                                <th className="px-3 py-2 text-left font-semibold">Name</th>
                                                <th className="px-3 py-2 text-left font-semibold">Status</th>
                                                {COUNT_COLUMNS.map(([key, label]) => (
                                                    <th key={key} className="px-3 py-2 text-right font-semibold whitespace-nowrap">{label}</th>
                                                ))}
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {staff.map((st, i) => {
                                                const sent = sentFor(st.employeeId);
                                                return (
                                                    <tr
                                                        key={`${st.employeeId}-${i}`}
                                                        className={cn('border-t', st.isError && 'bg-red-50/60 dark:bg-red-950/20')}
                                                    >
                                                        <td className="px-3 py-1.5 font-mono">{st.employeeId || '-'}</td>
                                                        <td className="px-3 py-1.5 whitespace-nowrap">{st.name || sent?.name || '-'}</td>
                                                        <td className="px-3 py-1.5">
                                                            <span
                                                                className={cn(
                                                                    'px-1.5 py-0.5 rounded text-[11px] font-medium whitespace-nowrap',
                                                                    st.isError
                                                                        ? 'bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300'
                                                                        : st.isNewStaff
                                                                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                                                                            : 'bg-blue-100 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300'
                                                                )}
                                                            >
                                                                {st.isError ? 'Failed' : st.isNewStaff ? 'New' : 'Updated'}
                                                            </span>
                                                        </td>
                                                        {st.isError ? (
                                                            <td colSpan={COUNT_COLUMNS.length} className="px-3 py-1.5 text-red-700 dark:text-red-300">
                                                                {st.error || 'Import failed for this staff member'}
                                                            </td>
                                                        ) : (
                                                            COUNT_COLUMNS.map(([key]) => (
                                                                <td key={key} className="px-3 py-1.5 text-right tabular-nums whitespace-nowrap">
                                                                    {renderCount(st.counts?.[key], sent?.counts[key], Boolean(sent))}
                                                                </td>
                                                            ))
                                                        )}
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            )}

                            {warnings.length > 0 && (
                                <div className="rounded-lg border border-amber-200 bg-amber-50 dark:bg-amber-950/20 p-3">
                                    <div className="flex items-center gap-2 mb-2">
                                        <AlertTriangle className="w-4 h-4 text-amber-600" />
                                        <span className="text-sm font-medium text-amber-800 dark:text-amber-200">
                                            Warnings ({warnings.length})
                                        </span>
                                    </div>
                                    <ul className="space-y-1 max-h-48 overflow-auto">
                                        {warnings.map((w, i) => (
                                            <li key={`warning-${i}`} className="text-xs text-amber-700 dark:text-amber-300">
                                                • {w}
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                        </div>
                    );
                })()}

                {/* Footer Actions */}
                <DialogFooter className="shrink-0 flex items-center justify-end gap-2 pt-2.5 border-t">
                    <Button size="md" variant="outline" onClick={requestClose} disabled={isImporting || isValidating}>
                        {importResult ? 'Close' : 'Cancel'}
                    </Button>
                    {hasFile && !importResult && (
                        <Button
                            size="md"
                            variant="outline"
                            onClick={handleValidate}
                            disabled={isValidating || isImporting || totalRows === 0}
                        >
                            {isValidating ? (
                                <>
                                    <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                                    Validating...
                                </>
                            ) : (
                                <>
                                    <ShieldCheck className="w-3.5 h-3.5 mr-1.5" />
                                    Validate
                                </>
                            )}
                        </Button>
                    )}
                    {hasFile && !importResult && (
                        <Button
                            size="md"
                            color="success"
                            onClick={handleImport}
                            disabled={!canImport || isImporting || isValidating || totalRows === 0}
                            title={canImport ? undefined : 'Validate the data first. Import is enabled once validation passes.'}
                        >
                            {isImporting ? (
                                <>
                                    <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                                    Importing...
                                </>
                            ) : (
                                <>
                                    <Upload className="w-3.5 h-3.5 mr-1.5" />
                                    Import ({totalRows} rows)
                                </>
                            )}
                        </Button>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>

        <AlertDialog open={confirmDiscardOpen} onOpenChange={setConfirmDiscardOpen}>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>Discard this import?</AlertDialogTitle>
                    <AlertDialogDescription>
                        The file and any changes you made here have not been imported yet. If you leave now, they will be lost.
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel>Keep editing</AlertDialogCancel>
                    <AlertDialogAction
                        className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        onClick={() => {
                            setConfirmDiscardOpen(false);
                            handleClose();
                        }}
                    >
                        Discard
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>

        <AlertDialog open={sheetPendingDelete !== null} onOpenChange={(open) => !open && setSheetPendingDelete(null)}>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>Delete sheet &quot;{sheetPendingDelete !== null ? sheets[sheetPendingDelete]?.name : ''}&quot;?</AlertDialogTitle>
                    <AlertDialogDescription>
                        {sheetPendingDelete !== null ? sheets[sheetPendingDelete]?.rows.length ?? 0 : 0} row(s) in this sheet, including any changes made here,
                        will not be imported. The Excel file itself is not changed. You will need to validate again.
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction
                        className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        onClick={() => {
                            if (sheetPendingDelete !== null) deleteSheet(sheetPendingDelete);
                            setSheetPendingDelete(null);
                        }}
                    >
                        Delete sheet
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
        </>
    );
}
