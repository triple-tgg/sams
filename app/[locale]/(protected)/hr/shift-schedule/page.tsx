"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Calendar,
  CalendarDays,
  CalendarRange,
  Download,
  FileSpreadsheet,
  FileUp,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  List,
  Loader2,
  Moon,
  MoreVertical,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { PermissionActionGuard } from "@/components/partials/auth/PermissionActionGuard";
import { useMenuPermission } from "@/hooks/use-menu-permission";
import { MENU_REF } from "@/lib/permission-codes";
import { useApiTemplateDownload } from "@/hooks/use-api-template-download";
import { useQueryClient } from "@tanstack/react-query";
import {
  checkAssignmentsAgainstSaved,
  fetchSavedAssignmentsFor,
  importTimetableAssignments,
  parseTimetableAssignmentsFile,
  type ImportPreview,
  type TimetableAssignmentImportItem,
} from "@/lib/api/migration/hrTimeLeaveImport";
import ExcelImportPreviewDialog, { type ImportPreviewColumn } from "../_components/ExcelImportPreviewDialog";
import { useExcelImportFile } from "../_components/useExcelImportFile";
import { exportTimetableAssignments, getTimetableAssignmentsTemplate } from "@/lib/api/migration/hrTimeLeaveFiles";
import { cn } from "@/lib/utils";
import { isOvernight, toTimeInput, type StaffTimeTable } from "@/lib/api/master/staff-time-table";
import { useStaffTimeTables } from "@/lib/api/master/staff-time-table.hooks";
import {
  assignmentKey,
  dateKeyOf,
  fromDateKey,
  getAssignments,
  indexAssignments,
  monthDateKeys,
  shiftMonth,
  shiftWeek,
  toApiDateTime,
  SHIFT_KIND_STYLE,
  displayCode,
  shiftKindOf,
  timeTableCodeKey,
  toDateKey,
  weekDateKeys,
  type StaffTimeTableAssignment,
} from "@/lib/api/hr/staff-time-table-assignment";
import {
  useAssignmentList,
  useAssignmentsOnDates,
  useDeleteAssignment,
  useStaffOptions,
  useUpsertAssignment,
  timeLeaveKeys,
} from "@/lib/api/hr/time-leave.hooks";
import ShiftAssignDialog, { timeTableLabel, type ShiftAssignValues } from "./ShiftAssignDialog";
import RemoveShiftDialog from "./RemoveShiftDialog";
import ReplaceShiftDialog, { type ReplaceShiftTarget } from "./ReplaceShiftDialog";
import { useReAutoRoster } from "../_components/useReAutoRoster";

const MENU_CODE = MENU_REF.HR_SHIFT_SCHEDULE;

const IMPORT_COLUMNS: ImportPreviewColumn[] = [
  { key: "employee", label: "Employee" },
  { key: "employeeId", label: "Employee ID" },
  { key: "onDate", label: "Date", className: "whitespace-nowrap" },
  { key: "timetable", label: "Timetable" },
  { key: "timeTableCode", label: "Code" },
];

/** Import rows against the shifts already saved on the dates in the file */
const checkImport = async (p: ImportPreview<TimetableAssignmentImportItem>) =>
  checkAssignmentsAgainstSaved(p, await fetchSavedAssignmentsFor(p));
const STAFF_PER_PAGE = 20;
const LIST_PER_PAGE = 20;

type View = "day" | "week" | "month" | "list";
type CalendarView = Exclude<View, "list">;

/** What one period is called in texts like "Only staff with shifts this week" */
const PERIOD_NAME: Record<CalendarView, string> = { day: "day", week: "week", month: "month" };
/** Step for the arrows and the name of the button that goes back to today */
const STEP: Record<CalendarView, { move: (d: Date, n: number) => Date; today: string }> = {
  day: { move: (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n), today: "Today" },
  week: { move: shiftWeek, today: "This Week" },
  month: { move: shiftMonth, today: "This Month" },
};
type DialogState =
  | { open: false }
  | { open: true; employeeId?: string; dateKey?: string; existing: StaffTimeTableAssignment | null };

const isSuccess = (res?: { message?: string; error?: string; responseData?: unknown }) =>
  !!res && !res.error && (res.message?.toLowerCase() === "success" || !!res.responseData);

const dayHeader = (key: string) => {
  const d = fromDateKey(key);
  return {
    weekday: d.toLocaleDateString("en-GB", { weekday: "short" }),
    date: d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" }),
  };
};

const periodLabel = (view: CalendarView, keys: string[]) => {
  const first = fromDateKey(keys[0]);
  if (view === "day") {
    return first.toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short", year: "numeric" });
  }
  if (view === "month") return first.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  const last = fromDateKey(keys[keys.length - 1]);
  const opts: Intl.DateTimeFormatOptions = { day: "2-digit", month: "short" };
  return `${first.toLocaleDateString("en-GB", opts)} – ${last.toLocaleDateString("en-GB", {
    ...opts,
    year: "numeric",
  })}`;
};

const ShiftSchedulePage = () => {
  const perm = useMenuPermission(MENU_CODE);
  const queryClient = useQueryClient();
  const excelImport = useExcelImportFile(parseTimetableAssignmentsFile, checkImport);
  const { downloadTemplate, isDownloading: isDownloadingTemplate } = useApiTemplateDownload(getTimetableAssignmentsTemplate);
  const { downloadTemplate: downloadExport, isDownloading: isExporting } = useApiTemplateDownload(exportTimetableAssignments);
  const [view, setView] = useState<View>("week");
  const [anchor, setAnchor] = useState(() => new Date());
  const [search, setSearch] = useState("");
  const [onlyAssigned, setOnlyAssigned] = useState(false);
  const [staffPage, setStaffPage] = useState(1);
  const [dialog, setDialog] = useState<DialogState>({ open: false });
  // The shift waiting for the user to confirm its removal
  const [removeTarget, setRemoveTarget] = useState<StaffTimeTableAssignment | null>(null);
  // An Assign Shift save waiting for the user to confirm it replaces the shift already on that day
  const [replaceTarget, setReplaceTarget] = useState<(ReplaceShiftTarget & { values: ShiftAssignValues }) | null>(null);

  // List view filters (sent to the API)
  const [listEmployee, setListEmployee] = useState("");
  const [listCode, setListCode] = useState("");
  const [listDate, setListDate] = useState("");
  const [listPage, setListPage] = useState(1);

  const calendarView: CalendarView = view === "list" ? "week" : view;
  const gridKeys = useMemo(
    () =>
      calendarView === "day" ? [toDateKey(anchor)] : calendarView === "month" ? monthDateKeys(anchor) : weekDateKeys(anchor),
    [calendarView, anchor]
  );
  const period = PERIOD_NAME[calendarView];
  const todayKey = toDateKey(new Date());

  const staffQuery = useStaffOptions();
  const tablesQuery = useStaffTimeTables();
  const gridQuery = useAssignmentsOnDates(view !== "list" ? gridKeys : []);
  const listParams = { employeeId: listEmployee, timeTableCode: listCode, onDate: listDate, page: listPage, perPage: LIST_PER_PAGE };
  const listQuery = useAssignmentList(listParams, view === "list");
  const upsert = useUpsertAssignment();
  const remove = useDeleteAssignment();
  const autoRoster = useReAutoRoster("hr.shift-schedule.re-auto-roster");

  const staff = useMemo(() => staffQuery.data ?? [], [staffQuery.data]);
  const timeTables = useMemo(
    () => (tablesQuery.data?.responseData ?? []).filter((t) => t.isdelete !== true),
    [tablesQuery.data]
  );
  const tableByCode = useMemo(() => {
    const map = new Map<string, StaffTimeTable>();
    for (const t of timeTables) if (t.code) map.set(t.code.trim().toUpperCase(), t);
    return map;
  }, [timeTables]);
  const staffByEmployee = useMemo(() => {
    const map = new Map<string, (typeof staff)[number]>();
    for (const s of staff) if (s.employeeId) map.set(s.employeeId.trim().toUpperCase(), s);
    return map;
  }, [staff]);

  const gridIndex = useMemo(() => indexAssignments(gridQuery.data ?? []), [gridQuery.data]);
  const assignedEmployees = useMemo(
    () => new Set((gridQuery.data ?? []).map((a) => (a.employeeId ?? "").trim().toUpperCase())),
    [gridQuery.data]
  );

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return staff.filter(
      (s) =>
        (!onlyAssigned || assignedEmployees.has((s.employeeId ?? "").trim().toUpperCase())) &&
        (!q || s.label.toLowerCase().includes(q))
    );
  }, [staff, search, onlyAssigned, assignedEmployees]);
  const staffPages = Math.max(1, Math.ceil(rows.length / STAFF_PER_PAGE));
  const pageRows = rows.slice((staffPage - 1) * STAFF_PER_PAGE, staffPage * STAFF_PER_PAGE);
  useEffect(() => setStaffPage(1), [search, onlyAssigned]);
  useEffect(() => {
    if (staffPage > staffPages) setStaffPage(staffPages);
  }, [staffPage, staffPages]);
  useEffect(() => setListPage(1), [listEmployee, listCode, listDate]);

  // Assignments whose employee id is not an active staff member (still shown in the List view)
  const unknownCount = useMemo(
    () => [...assignedEmployees].filter((id) => id && !staffByEmployee.has(id)).length,
    [assignedEmployees, staffByEmployee]
  );

  const openCell = (employeeId: string, dateKey: string, existing: StaffTimeTableAssignment | null) => {
    if (existing ? !perm.canView : !perm.canCreate) return;
    setDialog({ open: true, employeeId, dateKey, existing });
  };
  const close = () => setDialog({ open: false });

  /** The shift already saved for this staff member on this date, so a new one replaces it instead of doubling up */
  const findSaved = async (values: ShiftAssignValues): Promise<StaffTimeTableAssignment | null> => {
    const res = await getAssignments({ employeeId: values.employeeId, onDate: values.dateKey, page: 1, perPage: 20 });
    const key = assignmentKey(values.employeeId, values.dateKey);
    return (res.responseData ?? []).find((a) => assignmentKey(a.employeeId, dateKeyOf(a.onDate)) === key) ?? null;
  };

  const saveShift = (values: ShiftAssignValues, existing: StaffTimeTableAssignment | null) => {
    upsert.mutate(
      {
        timeAttendanceId: existing?.timeAttendanceId ?? 0,
        employeeId: values.employeeId,
        onDate: toApiDateTime(values.dateKey),
        timeTableCode: values.timeTableCode,
        ...(values.assignState ? { assignState: values.assignState } : {}),
      },
      {
        onSuccess: (res) => {
          if (isSuccess(res)) {
            toast.success(existing ? "Shift updated" : "Shift assigned");
            setReplaceTarget(null);
            close();
          } else toast.error(res?.error || "Failed to save shift");
        },
        onError: (err) => toast.error(err.message || "Failed to save shift"),
      }
    );
  };

  const handleSave = async (values: ShiftAssignValues) => {
    // Changing a shift that was opened from the grid or the list: the user already sees what is replaced
    if (dialog.open && dialog.existing) {
      if (!perm.canEdit) return;
      saveShift(values, dialog.existing);
      return;
    }
    let existing: StaffTimeTableAssignment | null;
    try {
      existing = await findSaved(values);
    } catch (err) {
      toast.error((err as Error).message || "Failed to check existing shifts");
      return;
    }
    if (!existing) {
      if (!perm.canCreate) {
        toast.error("You cannot assign shifts");
        return;
      }
      saveShift(values, null);
      return;
    }
    if (!perm.canEdit) {
      toast.error("This staff member already has a shift on that date");
      return;
    }
    const sameCode = displayCode(existing).toUpperCase() === values.timeTableCode.trim().toUpperCase();
    if (sameCode) {
      toast.info(`${values.employeeId} already has ${displayCode(existing)} on that date`);
      return;
    }
    // Ask before the shift already saved on that day is replaced
    setReplaceTarget({ existing, newCode: values.timeTableCode, values });
  };

  /** Asks first; the shift is deleted only from the confirm dialog */
  const askRemove = (assignment: StaffTimeTableAssignment) => {
    if (perm.canDelete) setRemoveTarget(assignment);
  };

  const handleRemove = (assignment: StaffTimeTableAssignment) => {
    if (!perm.canDelete) return;
    remove.mutate(assignment.timeAttendanceId, {
      onSuccess: (res) => {
        if (isSuccess(res)) {
          toast.success("Shift removed");
          setRemoveTarget(null);
          close();
        } else toast.error(res?.error || "Failed to remove shift");
      },
      onError: (err) => toast.error(err.message || "Failed to remove shift"),
    });
  };

  const shiftChip = (a: StaffTimeTableAssignment) => {
    const t = tableByCode.get(timeTableCodeKey(a.timeTableCode));
    return (
      <span
        key={a.timeAttendanceId}
        className={cn(
          "block w-full rounded text-left leading-tight",
          // Month: code only; Day: one line with the details; Week: code over the times
          calendarView === "month"
            ? "truncate px-0.5 py-1 text-center text-[10px] font-semibold"
            : calendarView === "day"
              ? "flex flex-wrap items-center gap-x-3 gap-y-0.5 px-2.5 py-1.5 text-sm"
              : "px-1.5 py-1 text-xs",
          // Red "*" day off, blue "(LE)" leave, green work day; a code not in Time Tables stays amber
          t ? SHIFT_KIND_STYLE[shiftKindOf(a.timeTableCode, a.assignState)].className : "bg-warning/10 text-warning"
        )}
        title={
          t
            ? `${SHIFT_KIND_STYLE[shiftKindOf(a.timeTableCode, a.assignState)].label} · ${timeTableLabel({ ...t, code: displayCode(a) || t.code })}${t.name ? ` — ${t.name}` : ""}`
            : `${a.timeTableCode} is not in Time Tables`
        }
      >
        {calendarView === "month" ? (
          // The colour already says day off / leave, so the * / (LE) mark is left out to fit the cell
          displayCode(a).replace(/^(?:\s*(?:\*|\(\s*LE\s*\)))+\s*/i, "")
        ) : (
          <>
            <span className={cn("font-semibold", calendarView === "week" && "block")}>{displayCode(a)}</span>
            {t && (
              <span className="flex items-center gap-0.5 tabular-nums opacity-80">
                {toTimeInput(t.validCheckInTime)}–{toTimeInput(t.validCheckOutTime)}
                {isOvernight(t.validCheckInTime, t.validCheckOutTime) && <Moon className="h-3 w-3" />}
              </span>
            )}
            {calendarView === "day" && t && (
              <>
                <span className="opacity-80">{SHIFT_KIND_STYLE[shiftKindOf(a.timeTableCode, a.assignState)].label}</span>
                <span className="tabular-nums opacity-80">{t.workingHour} h</span>
                {t.startRestTime && t.endRestTime && (
                  <span className="tabular-nums opacity-80">
                    Rest {toTimeInput(t.startRestTime)}–{toTimeInput(t.endRestTime)}
                  </span>
                )}
                {t.name && t.name !== t.code && <span className="opacity-80">{t.name}</span>}
              </>
            )}
          </>
        )}
      </span>
    );
  };

  /** Day view: how many staff work each time table that day, plus active staff with no shift */
  const daySummary = useMemo(() => {
    if (calendarView !== "day") return null;
    const counts = new Map<string, { code: string; kind: ReturnType<typeof shiftKindOf>; count: number }>();
    for (const a of gridQuery.data ?? []) {
      const code = displayCode(a) || "-";
      const entry = counts.get(code) ?? { code, kind: shiftKindOf(a.timeTableCode, a.assignState), count: 0 };
      entry.count += 1;
      counts.set(code, entry);
    }
    const unassigned = staff.filter((s) => !assignedEmployees.has((s.employeeId ?? "").trim().toUpperCase())).length;
    return { items: [...counts.values()].sort((a, b) => b.count - a.count || a.code.localeCompare(b.code)), unassigned };
  }, [calendarView, gridQuery.data, staff, assignedEmployees]);

  const isLoadingGrid = staffQuery.isLoading || gridQuery.isLoading || tablesQuery.isLoading;
  const loadError = staffQuery.error || gridQuery.error || tablesQuery.error;
  const listRows = listQuery.data?.responseData ?? [];
  const listTotal = listQuery.data?.total ?? 0;
  const listPages = Math.max(1, Math.ceil(listTotal / LIST_PER_PAGE));

  return (
    <div>
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2">
              <CalendarDays className="h-5 w-5" />
              Shift Schedule
            </CardTitle>
            <p className="mt-1 text-sm text-muted-foreground">
              Which time table each staff member works on each day. Click a day to assign or change a shift.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2" data-tour="hr.shift-schedule.header-actions">
            <div className="flex rounded-md border p-0.5">
              {(
                [
                  ["day", "Day", Calendar],
                  ["week", "Week", LayoutGrid],
                  ["month", "Month", CalendarRange],
                  ["list", "List", List],
                ] as const
              ).map(([key, label, Icon]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={view === key}
                  onClick={() => setView(key)}
                  className={cn(
                    "flex items-center gap-1.5 rounded px-3 py-1 text-sm",
                    view === key ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </button>
              ))}
            </div>
            <PermissionActionGuard menuCode={MENU_CODE} action="canCreate">
              <Button size="sm" onClick={() => setDialog({ open: true, existing: null })}>
                <Plus className="mr-2 h-4 w-4" />
                Assign Shift
              </Button>
              <input
                ref={excelImport.inputRef}
                type="file"
                accept=".xlsx,.xls"
                className="hidden"
                onChange={excelImport.onFileChange}
              />
            </PermissionActionGuard>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8"
                  aria-label="More actions"
                  data-tour="hr.shift-schedule.more-actions"
                >
                  <MoreVertical className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                <DropdownMenuItem
                  onSelect={() => (view !== "list" ? gridQuery.refetch() : listQuery.refetch())}
                  disabled={gridQuery.isFetching || listQuery.isFetching}
                >
                  <RefreshCw
                    className={cn("mr-2 h-4 w-4", (gridQuery.isFetching || listQuery.isFetching) && "animate-spin")}
                  />
                  Refresh
                </DropdownMenuItem>
                {autoRoster.menuItem}
                {(perm.canExport || perm.canCreate) && <DropdownMenuSeparator />}
                <PermissionActionGuard menuCode={MENU_CODE} action="canCreate">
                  <DropdownMenuItem
                    onSelect={excelImport.pickFile}
                    disabled={excelImport.isReading}
                    data-tour="hr.shift-schedule.import"
                  >
                    {excelImport.isReading ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <FileUp className="mr-2 h-4 w-4" />
                    )}
                    Import Excel
                  </DropdownMenuItem>
                </PermissionActionGuard>
                <PermissionActionGuard menuCode={MENU_CODE} action="canExport">
                  <DropdownMenuItem onSelect={downloadExport} disabled={isExporting}>
                    {isExporting ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <FileSpreadsheet className="mr-2 h-4 w-4" />
                    )}
                    Export
                  </DropdownMenuItem>
                </PermissionActionGuard>
                <PermissionActionGuard menuCode={MENU_CODE} action="canCreate">
                  <DropdownMenuItem onSelect={downloadTemplate} disabled={isDownloadingTemplate}>
                    {isDownloadingTemplate ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <Download className="mr-2 h-4 w-4" />
                    )}
                    Template
                  </DropdownMenuItem>
                </PermissionActionGuard>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </CardHeader>

        <CardContent>
          {view !== "list" ? (
            <>
              <div className="mb-4 flex flex-wrap items-end justify-between gap-3" data-tour="hr.shift-schedule.week-filters">
                <div className="flex flex-wrap items-end gap-3">
                  <div className="w-full max-w-[280px]">
                    <label className="mb-1 block text-xs font-medium text-muted-foreground">Staff</label>
                    <div className="relative">
                      <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        placeholder="Search employee ID or name..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        className="h-9 pl-9"
                      />
                    </div>
                  </div>
                  <div className="flex h-9 items-center gap-2">
                    <Switch id="only-assigned" checked={onlyAssigned} onCheckedChange={setOnlyAssigned} />
                    <Label htmlFor="only-assigned" className="text-sm font-normal">
                      Only staff with shifts this {period}
                    </Label>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setAnchor((a) => STEP[calendarView].move(a, -1))}
                    aria-label={`Previous ${period}`}
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => setAnchor(new Date())}>
                    {STEP[calendarView].today}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setAnchor((a) => STEP[calendarView].move(a, 1))}
                    aria-label={`Next ${period}`}
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                  <Input
                    type="date"
                    aria-label="Go to date"
                    title="Go to date"
                    value={toDateKey(anchor)}
                    onChange={(e) => e.target.value && setAnchor(fromDateKey(e.target.value))}
                    className="h-8 w-[150px]"
                  />
                  <span className="min-w-[170px] text-sm font-medium">{periodLabel(calendarView, gridKeys)}</span>
                </div>
              </div>

              {daySummary && !isLoadingGrid && !loadError && (
                <div className="mb-3 flex flex-wrap items-center gap-1.5 text-xs">
                  {daySummary.items.map((i) => (
                    <span key={i.code} className={cn("rounded px-2 py-1 font-medium", SHIFT_KIND_STYLE[i.kind].className)}>
                      {i.code} <span className="tabular-nums opacity-80">· {i.count}</span>
                    </span>
                  ))}
                  <span className="rounded bg-muted px-2 py-1 text-muted-foreground">
                    No shift <span className="tabular-nums">· {daySummary.unassigned}</span>
                  </span>
                </div>
              )}

              {loadError ? (
                <div className="py-8 text-center text-destructive">
                  <p>Failed to load the schedule: {loadError.message}</p>
                  <Button variant="outline" className="mt-4" onClick={() => gridQuery.refetch()}>
                    Try Again
                  </Button>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-md border">
                  <Table className="table-fixed">
                    <TableHeader data-tour="hr.shift-schedule.grid-header">
                      <TableRow>
                        <TableHead className="sticky left-0 z-10 w-[220px] bg-background">Staff</TableHead>
                        {gridKeys.map((key) => {
                          const h = dayHeader(key);
                          return (
                            <TableHead
                              key={key}
                              className={cn(
                                "text-center",
                                calendarView === "month" ? "w-[76px] px-1" : calendarView === "week" ? "w-[120px]" : "",
                                key === todayKey && "bg-primary/5 text-primary"
                              )}
                            >
                              <div className="text-xs">{calendarView === "month" ? h.weekday.slice(0, 2) : h.weekday}</div>
                              <div className="text-xs font-normal normal-case">
                                {calendarView === "month" ? fromDateKey(key).getDate() : h.date}
                              </div>
                            </TableHead>
                          );
                        })}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {isLoadingGrid ? (
                        Array.from({ length: 6 }).map((_, i) => (
                          <TableRow key={i}>
                            <TableCell className="sticky left-0 bg-background">
                              <Skeleton className="h-4 w-40" />
                            </TableCell>
                            {gridKeys.map((k) => (
                              <TableCell key={k}>
                                <Skeleton className={cn("mx-auto h-8", calendarView === "month" ? "w-10" : "w-20")} />
                              </TableCell>
                            ))}
                          </TableRow>
                        ))
                      ) : pageRows.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={gridKeys.length + 1} className="py-10 text-center normal-case text-muted-foreground">
                            {search || onlyAssigned ? "No matching staff" : "No active staff"}
                          </TableCell>
                        </TableRow>
                      ) : (
                        pageRows.map((s) => (
                          <TableRow key={s.id}>
                            <TableCell className="sticky left-0 z-10 bg-background normal-case">
                              <div className="flex items-center gap-1.5 text-xs font-semibold text-primary">
                                {s.employeeId}
                                {s.stationCode && (
                                  <span className="rounded bg-muted px-1 py-px text-[10px] font-medium text-muted-foreground">
                                    {s.stationCode}
                                  </span>
                                )}
                              </div>
                              <div className="truncate text-sm" title={s.fullNameEn || s.name || undefined}>
                                {s.fullNameEn || s.name || "-"}
                              </div>
                            </TableCell>
                            {gridKeys.map((key) => {
                              const list = s.employeeId ? (gridIndex.get(assignmentKey(s.employeeId, key)) ?? []) : [];
                              const first = list[0] ?? null;
                              const clickable = first ? perm.canView : perm.canCreate;
                              return (
                                <TableCell
                                  key={key}
                                  className={cn("p-1 align-top", key === todayKey && "bg-primary/5")}
                                >
                                  {s.employeeId && clickable ? (
                                    <button
                                      type="button"
                                      onClick={() => openCell(s.employeeId!, key, first)}
                                      className={cn(
                                        "flex w-full flex-col gap-1 rounded border border-transparent p-0.5 hover:border-primary/40",
                                        calendarView === "month" ? "min-h-[32px]" : calendarView === "day" ? "min-h-[36px]" : "min-h-[44px]",
                                        !first && "items-center justify-center text-muted-foreground/40 hover:text-primary"
                                      )}
                                      aria-label={first ? `Change shift on ${key}` : `Assign shift on ${key}`}
                                    >
                                      {first ? (
                                        list.map(shiftChip)
                                      ) : calendarView === "day" ? (
                                        <span className="flex items-center gap-1 text-xs">
                                          <Plus className="h-4 w-4" /> Assign
                                        </span>
                                      ) : (
                                        <Plus className={calendarView === "month" ? "h-3.5 w-3.5" : "h-4 w-4"} />
                                      )}
                                    </button>
                                  ) : (
                                    <div className="flex min-h-[32px] flex-col gap-1 p-0.5">{list.map(shiftChip)}</div>
                                  )}
                                </TableCell>
                              );
                            })}
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              )}

              {!isLoadingGrid && rows.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-4 px-1 text-xs text-muted-foreground">
                  {(["work", "dayOff", "leave"] as const).map((k) => (
                    <span key={k} className="flex items-center gap-1.5">
                      <span className={cn("inline-block h-3 w-5 rounded-sm", SHIFT_KIND_STYLE[k].swatch)} /> {SHIFT_KIND_STYLE[k].label}
                    </span>
                  ))}
                  <span className="flex items-center gap-1.5">
                    <span className="inline-block h-3 w-5 rounded-sm bg-warning/10" /> Not in Time Tables
                  </span>
                </div>
              )}

              {!isLoadingGrid && rows.length > 0 && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 px-1">
                  <div className="text-sm text-muted-foreground">
                    Showing {(staffPage - 1) * STAFF_PER_PAGE + 1} to {Math.min(staffPage * STAFF_PER_PAGE, rows.length)} of{" "}
                    {rows.length} staff
                    {unknownCount > 0 &&
                      ` · ${unknownCount} employee ID${unknownCount === 1 ? "" : "s"} with shifts this ${period} are not active staff (see List)`}
                  </div>
                  {staffPages > 1 && (
                    <div className="flex items-center gap-2">
                      <Button variant="outline" size="sm" onClick={() => setStaffPage((p) => p - 1)} disabled={staffPage <= 1}>
                        <ChevronLeft className="h-4 w-4" />
                        Previous
                      </Button>
                      <span className="px-2 text-sm">
                        Page <span className="font-medium">{staffPage}</span>{" "}
                        <span className="text-muted-foreground">of {staffPages}</span>
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setStaffPage((p) => p + 1)}
                        disabled={staffPage >= staffPages}
                      >
                        Next
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            <>
              <div className="mb-4 flex flex-wrap items-end gap-3">
                <div className="w-[200px]">
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">Employee ID</label>
                  <Input value={listEmployee} onChange={(e) => setListEmployee(e.target.value)} className="h-9" placeholder="e.g. TS001" />
                </div>
                <div className="w-[180px]">
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">Time Table Code</label>
                  <Input value={listCode} onChange={(e) => setListCode(e.target.value)} className="h-9" placeholder="e.g. BKK-D" />
                </div>
                <div className="w-[180px]">
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">Date</label>
                  <Input type="date" value={listDate} onChange={(e) => setListDate(e.target.value)} className="h-9" />
                </div>
              </div>

              <div className="overflow-x-auto rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[130px]">Date</TableHead>
                      <TableHead className="w-[130px]">Employee ID</TableHead>
                      <TableHead className="min-w-[180px]">Name</TableHead>
                      <TableHead className="min-w-[200px]">Time Table</TableHead>
                      <TableHead className="w-[110px] text-center">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {listQuery.isLoading ? (
                      Array.from({ length: 5 }).map((_, i) => (
                        <TableRow key={i}>
                          {Array.from({ length: 5 }).map((__, j) => (
                            <TableCell key={j}>
                              <Skeleton className="h-4 w-24" />
                            </TableCell>
                          ))}
                        </TableRow>
                      ))
                    ) : listQuery.error ? (
                      <TableRow>
                        <TableCell colSpan={5} className="py-8 text-center normal-case text-destructive">
                          Failed to load shifts: {listQuery.error.message}
                        </TableCell>
                      </TableRow>
                    ) : listRows.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="py-10 text-center normal-case text-muted-foreground">
                          No shifts found
                        </TableCell>
                      </TableRow>
                    ) : (
                      listRows.map((a) => {
                        const person = staffByEmployee.get((a.employeeId ?? "").trim().toUpperCase());
                        const t = tableByCode.get(timeTableCodeKey(a.timeTableCode));
                        return (
                          <TableRow key={a.timeAttendanceId}>
                            <TableCell className="text-sm tabular-nums">{dateKeyOf(a.onDate)}</TableCell>
                            <TableCell className="text-sm font-semibold text-primary">{a.employeeId}</TableCell>
                            <TableCell className="text-sm normal-case">
                              {person ? person.fullNameEn || person.name : <span className="text-muted-foreground">Not an active staff member</span>}
                            </TableCell>
                            <TableCell className="text-sm normal-case">
                              {/* The saved code, "*" / "(LE)" marks included */}
                              {t ? (
                                <span
                                  className={cn("rounded px-1.5 py-0.5", SHIFT_KIND_STYLE[shiftKindOf(a.timeTableCode, a.assignState)].className)}
                                  title={SHIFT_KIND_STYLE[shiftKindOf(a.timeTableCode, a.assignState)].label}
                                >
                                  {timeTableLabel({ ...t, code: displayCode(a) || t.code })}
                                </span>
                              ) : (
                                <span className="text-warning">{a.timeTableCode} (not in Time Tables)</span>
                              )}
                            </TableCell>
                            <TableCell className="text-center">
                              <div className="flex justify-center gap-1">
                                {perm.canEdit && (
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8"
                                    aria-label="Change shift"
                                    onClick={() => setDialog({ open: true, existing: a })}
                                  >
                                    <Pencil className="h-4 w-4" />
                                  </Button>
                                )}
                                {perm.canDelete && (
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 text-destructive"
                                    aria-label="Remove shift"
                                    onClick={() => askRemove(a)}
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </div>

              {listTotal > 0 && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 px-1">
                  <div className="text-sm text-muted-foreground">
                    Showing {(listPage - 1) * LIST_PER_PAGE + 1} to {Math.min(listPage * LIST_PER_PAGE, listTotal)} of{" "}
                    {listTotal} shift{listTotal === 1 ? "" : "s"}
                  </div>
                  {listPages > 1 && (
                    <div className="flex items-center gap-2">
                      <Button variant="outline" size="sm" onClick={() => setListPage((p) => p - 1)} disabled={listPage <= 1}>
                        <ChevronLeft className="h-4 w-4" />
                        Previous
                      </Button>
                      <span className="px-2 text-sm">
                        Page <span className="font-medium">{listPage}</span>{" "}
                        <span className="text-muted-foreground">of {listPages}</span>
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setListPage((p) => p + 1)}
                        disabled={listPage >= listPages}
                      >
                        Next
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialog.open} onOpenChange={(o) => !o && !upsert.isPending && !remove.isPending && close()}>
        <DialogContent className="sm:max-w-[480px]">
          {dialog.open && (
            <ShiftAssignDialog
              key={`${dialog.employeeId ?? ""}-${dialog.dateKey ?? ""}-${dialog.existing?.timeAttendanceId ?? 0}`}
              employeeId={dialog.employeeId}
              dateKey={dialog.dateKey}
              existing={dialog.existing}
              staff={staff}
              timeTables={timeTables}
              canSave={dialog.existing ? perm.canEdit : perm.canCreate}
              canRemove={perm.canDelete}
              isSaving={upsert.isPending}
              isRemoving={remove.isPending}
              onClose={close}
              onSave={handleSave}
              onRemove={askRemove}
            />
          )}
        </DialogContent>
      </Dialog>

      <RemoveShiftDialog
        target={removeTarget}
        staffName={(() => {
          const p = removeTarget && staffByEmployee.get((removeTarget.employeeId ?? "").trim().toUpperCase());
          return p ? p.fullNameEn || p.name || undefined : undefined;
        })()}
        isRemoving={remove.isPending}
        onCancel={() => setRemoveTarget(null)}
        onConfirm={handleRemove}
      />

      {autoRoster.dialog}

      <ReplaceShiftDialog
        target={replaceTarget}
        staffName={(() => {
          const p = replaceTarget && staffByEmployee.get(replaceTarget.values.employeeId.trim().toUpperCase());
          return p ? p.fullNameEn || p.name || undefined : undefined;
        })()}
        isSaving={upsert.isPending}
        onCancel={() => setReplaceTarget(null)}
        onConfirm={() => replaceTarget && saveShift(replaceTarget.values, replaceTarget.existing)}
      />

      <ExcelImportPreviewDialog
        open={excelImport.open}
        onOpenChange={excelImport.setOpen}
        title="Import Shift Assignments"
        itemLabel={{ one: "shift assignment", many: "shift assignments" }}
        fileName={excelImport.fileName}
        preview={excelImport.preview}
        columns={IMPORT_COLUMNS}
        onImport={importTimetableAssignments}
        onImported={() => queryClient.invalidateQueries({ queryKey: timeLeaveKeys.assignments })}
      />
    </div>
  );
};

export default ShiftSchedulePage;
