"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  Download,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileSpreadsheet,
  FileUp,
  Info,
  Loader2,
  MoreHorizontal,
  MoreVertical,
  Pencil,
  Plus,
  RefreshCw,
  Sun,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PermissionActionGuard } from "@/components/partials/auth/PermissionActionGuard";
import { useMenuPermission } from "@/hooks/use-menu-permission";
import { MENU_REF } from "@/lib/permission-codes";
import { useApiTemplateDownload } from "@/hooks/use-api-template-download";
import { useQueryClient } from "@tanstack/react-query";
import {
  checkLeavesAgainstSaved,
  fetchAllLeaves,
  importLeaves,
  parseLeavesFile,
  type ImportPreview,
  type StaffLeaveImportItem,
} from "@/lib/api/migration/hrTimeLeaveImport";
import ExcelImportPreviewDialog, { type ImportPreviewColumn } from "../_components/ExcelImportPreviewDialog";
import { useExcelImportFile } from "../_components/useExcelImportFile";
import { exportLeaves, getLeavesTemplate } from "@/lib/api/migration/hrTimeLeaveFiles";
import { cn } from "@/lib/utils";
import OptionCombobox, {
  type IdOption,
} from "@/app/[locale]/(protected)/master-data/staff-department-mapping/components/OptionCombobox";
import { formatDateTime } from "@/app/[locale]/(protected)/master-data/_components/CodeNameMasterFormDialog";
import { staffLeaveTypeApi } from "@/lib/api/master/code-name-master";
import { useCodeNameMasterList } from "@/lib/api/master/code-name-master.hooks";
import { dateKeyOf, fromDateKey } from "@/lib/api/hr/staff-time-table-assignment";
import {
  LEAVE_STATUS,
  LEAVE_STATUSES,
  leaveStatusOf,
  toLeaveReviewRequest,
  toLeaveUpsertRequest,
  type LeaveFormValues,
  type StaffLeave,
} from "@/lib/api/hr/staff-leave";
import {
  timeLeaveKeys,
  useDeleteLeave,
  useLeaveList,
  useStaffLabelsById,
  useStaffOptions,
  useUpsertLeave,
} from "@/lib/api/hr/time-leave.hooks";
import LeaveFormDialog from "./LeaveFormDialog";
import { useReAutoRoster } from "../_components/useReAutoRoster";

const MENU_CODE = MENU_REF.HR_LEAVE;

const IMPORT_COLUMNS: ImportPreviewColumn[] = [
  { key: "employee", label: "Employee" },
  { key: "employeeId", label: "Employee ID" },
  { key: "leaveType", label: "Leave Type" },
  { key: "leaveStatus", label: "Leave Status" },
  { key: "startDate", label: "Start", className: "whitespace-nowrap" },
  { key: "endDate", label: "End", className: "whitespace-nowrap" },
  { key: "amountDay", label: "Days" },
  { key: "reason", label: "Reason", className: "max-w-[200px] truncate" },
];

/** Import rows against all saved leave, so the same leave is not saved twice */
const checkImport = async (p: ImportPreview<StaffLeaveImportItem>) => checkLeavesAgainstSaved(p, await fetchAllLeaves());
const PER_PAGE = 15;

type ReviewAction = "approve" | "reject";
type DialogState =
  | { kind: "closed" }
  | { kind: "add" }
  | { kind: "view" | "edit" | "delete"; leave: StaffLeave }
  | { kind: "review"; leave: StaffLeave; action: ReviewAction };

const REVIEW: Record<ReviewAction, { status: number; title: string; button: string; toast: string }> = {
  approve: { status: LEAVE_STATUS.APPROVED, title: "Approve Leave", button: "Approve", toast: "Leave approved" },
  reject: { status: LEAVE_STATUS.REJECTED, title: "Reject Leave", button: "Reject", toast: "Leave rejected" },
};

const TONE: Record<string, string> = {
  warning: "bg-warning/10 text-warning",
  success: "bg-success/10 text-success",
  destructive: "bg-destructive/10 text-destructive",
  muted: "bg-muted text-muted-foreground",
};

const isSuccess = (res?: { message?: string; error?: string; responseData?: unknown }) =>
  !!res && !res.error && (res.message?.toLowerCase() === "success" || !!res.responseData);

const prettyDate = (value?: string | null) => {
  const key = dateKeyOf(value);
  return key ? fromDateKey(key).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "-";
};

/** The signed-in user's name, saved as the reviewer */
const currentUserName = (): string => {
  try {
    const u = JSON.parse(localStorage.getItem("user") || "{}");
    return u.userName || u.fullNameEn || u.fullName || "";
  } catch {
    return "";
  }
};

const LeavePage = () => {
  const perm = useMenuPermission(MENU_CODE);
  const queryClient = useQueryClient();
  const parseImport = useCallback(
    (data: ArrayBuffer) => parseLeavesFile(data, { canReview: perm.canEdit }),
    [perm.canEdit]
  );
  const excelImport = useExcelImportFile(parseImport, checkImport);
  const { downloadTemplate, isDownloading: isDownloadingTemplate } = useApiTemplateDownload(getLeavesTemplate);
  const { downloadTemplate: downloadExport, isDownloading: isExporting } = useApiTemplateDownload(exportLeaves);
  const [staffFilter, setStaffFilter] = useState<number | null>(null);
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [dialog, setDialog] = useState<DialogState>({ kind: "closed" });
  const [note, setNote] = useState("");
  const autoRoster = useReAutoRoster("hr.leave.re-auto-roster");

  const params = {
    staffId: staffFilter,
    staffLeaveTypeId: typeFilter === "all" ? null : Number(typeFilter),
    staffLeaveStatusId: statusFilter === "all" ? null : Number(statusFilter),
    page,
    perPage: PER_PAGE,
  };
  useEffect(() => setPage(1), [staffFilter, typeFilter, statusFilter]);

  const { data, isLoading, error, refetch, isFetching } = useLeaveList(params);
  const staffQuery = useStaffOptions();
  const typesQuery = useCodeNameMasterList(staffLeaveTypeApi);
  const upsert = useUpsertLeave();
  const remove = useDeleteLeave();

  const staffById = useMemo(() => new Map((staffQuery.data ?? []).map((s) => [s.id, s])), [staffQuery.data]);
  const staffOptions: IdOption[] = useMemo(
    () => (staffQuery.data ?? []).map((s) => ({ id: s.id, label: s.label })),
    [staffQuery.data]
  );
  const leaveTypes = useMemo(
    () =>
      (typesQuery.data?.responseData ?? []).filter(
        (t) => t.isdelete !== true && (t as { isActive?: boolean }).isActive !== false
      ),
    [typesQuery.data]
  );
  const typeById = useMemo(
    () => new Map((typesQuery.data?.responseData ?? []).map((t) => [t.id, t])),
    [typesQuery.data]
  );
  const leaveTypeOptions: IdOption[] = useMemo(
    () => leaveTypes.map((t) => ({ id: t.id, label: t.name ? `${t.name} (${t.code})` : t.code })),
    [leaveTypes]
  );

  const rows = (data?.responseData ?? []).filter((l) => l.isdelete !== true);
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PER_PAGE));

  // Leave of inactive staff: their names are fetched by id, as the staff list holds active staff only
  const missingStaffIds = useMemo(
    () => (staffQuery.isSuccess ? rows.map((l) => l.staffId).filter((id) => !staffById.has(id)) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [staffQuery.isSuccess, staffById, data]
  );
  const otherStaffLabels = useStaffLabelsById(missingStaffIds);
  const staffName = (id: number) => staffById.get(id)?.label ?? otherStaffLabels.get(id) ?? `Staff ${id}`;
  const typeName = (id: number) => {
    const t = typeById.get(id);
    return t ? t.name || t.code : `Type ${id}`;
  };

  const close = () => {
    setDialog({ kind: "closed" });
    setNote("");
  };

  const handleSave = (values: LeaveFormValues) => {
    const existing = dialog.kind === "edit" ? dialog.leave : null;
    if (existing ? !perm.canEdit : !perm.canCreate) return;
    upsert.mutate(toLeaveUpsertRequest(values, existing), {
      onSuccess: (res) => {
        if (isSuccess(res)) {
          toast.success(existing ? "Leave updated" : "Leave added");
          close();
        } else toast.error(res?.error || "Failed to save leave");
      },
      onError: (err) => toast.error(err.message || "Failed to save leave"),
    });
  };

  const handleReview = () => {
    if (dialog.kind !== "review" || !perm.canEdit) return;
    const action = REVIEW[dialog.action];
    upsert.mutate(toLeaveReviewRequest(dialog.leave, action.status, currentUserName(), note), {
      onSuccess: (res) => {
        if (isSuccess(res)) {
          toast.success(action.toast);
          close();
        } else toast.error(res?.error || "Failed to update leave");
      },
      onError: (err) => toast.error(err.message || "Failed to update leave"),
    });
  };

  const handleDelete = () => {
    if (dialog.kind !== "delete" || !perm.canDelete) return;
    remove.mutate(dialog.leave.id, {
      onSuccess: (res) => {
        if (isSuccess(res)) {
          toast.success("Leave deleted");
          close();
        } else toast.error(res?.error || "Failed to delete leave");
      },
      onError: (err) => toast.error(err.message || "Failed to delete leave"),
    });
  };

  const filtersOn = staffFilter !== null || typeFilter !== "all" || statusFilter !== "all";

  return (
    <div>
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Sun className="h-5 w-5" />
              Leave
            </CardTitle>
            <p className="mt-1 text-sm text-muted-foreground">Staff leave requests and their approval.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2" data-tour="hr.leave.header-actions">
            <PermissionActionGuard menuCode={MENU_CODE} action="canCreate">
              <Button size="sm" onClick={() => setDialog({ kind: "add" })}>
                <Plus className="mr-2 h-4 w-4" />
                Add Leave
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
                  data-tour="hr.leave.more-actions"
                >
                  <MoreVertical className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                <DropdownMenuItem onSelect={() => refetch()} disabled={isFetching}>
                  <RefreshCw className={cn("mr-2 h-4 w-4", isFetching && "animate-spin")} />
                  Refresh
                </DropdownMenuItem>
                {autoRoster.menuItem}
                {(perm.canExport || perm.canCreate) && <DropdownMenuSeparator />}
                <PermissionActionGuard menuCode={MENU_CODE} action="canCreate">
                  <DropdownMenuItem
                    onSelect={excelImport.pickFile}
                    disabled={excelImport.isReading}
                    data-tour="hr.leave.import"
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
          <div className="mb-4 flex items-start gap-2 rounded-md border border-info/30 bg-info/5 px-3 py-2 text-xs text-muted-foreground">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-info" />
            Leave statuses (Pending, Approved, Rejected) are fixed in the app until the backend provides a status
            list.
          </div>

          <div className="mb-4 flex flex-wrap items-end gap-3" data-tour="hr.leave.filters">
            <div className="w-full max-w-[300px]">
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Staff</label>
              <OptionCombobox
                value={staffFilter}
                options={staffOptions}
                placeholder="All staff"
                isLoading={staffQuery.isLoading}
                onChange={setStaffFilter}
              />
            </div>
            <div className="w-[180px]">
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Leave Type</label>
              <Select value={typeFilter} onValueChange={setTypeFilter}>
                <SelectTrigger className="h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All types</SelectItem>
                  {leaveTypes.map((t) => (
                    <SelectItem key={t.id} value={String(t.id)}>
                      {t.name || t.code}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="w-[160px]">
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Status</label>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  {LEAVE_STATUSES.map((s) => (
                    <SelectItem key={s.id} value={String(s.id)}>
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {filtersOn && (
              <Button
                variant="ghost"
                size="sm"
                className="h-9"
                onClick={() => {
                  setStaffFilter(null);
                  setTypeFilter("all");
                  setStatusFilter("all");
                }}
              >
                <X className="mr-1 h-4 w-4" />
                Clear
              </Button>
            )}
          </div>

          <div className="overflow-x-auto rounded-md border">
            <Table>
              <TableHeader data-tour="hr.leave.table-header">
                <TableRow>
                  <TableHead className="min-w-[200px]">Staff</TableHead>
                  <TableHead className="w-[140px]">Leave Type</TableHead>
                  <TableHead className="w-[210px]">Dates</TableHead>
                  <TableHead className="w-[70px]">Days</TableHead>
                  <TableHead className="min-w-[160px]">Reason</TableHead>
                  <TableHead className="w-[110px]">Status</TableHead>
                  <TableHead className="w-[170px]">Reviewed</TableHead>
                  <TableHead className="w-[70px] text-center">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <TableRow key={i}>
                      {Array.from({ length: 8 }).map((__, j) => (
                        <TableCell key={j}>
                          <Skeleton className="h-4 w-full max-w-[120px]" />
                        </TableCell>
                      ))}
                    </TableRow>
                  ))
                ) : error ? (
                  <TableRow>
                    <TableCell colSpan={8} className="py-8 text-center normal-case text-destructive">
                      Failed to load leaves: {error.message}
                    </TableCell>
                  </TableRow>
                ) : rows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="py-10 text-center normal-case text-muted-foreground">
                      {filtersOn ? "No matching leaves found" : "No leaves yet"}
                    </TableCell>
                  </TableRow>
                ) : (
                  rows.map((l) => {
                    const status = leaveStatusOf(l.staffLeaveStatusId);
                    const pending = l.staffLeaveStatusId === LEAVE_STATUS.PENDING;
                    return (
                      <TableRow key={l.id} className="cursor-pointer" onClick={() => setDialog({ kind: "view", leave: l })}>
                        <TableCell className="text-sm normal-case">{staffName(l.staffId)}</TableCell>
                        <TableCell className="text-sm normal-case">{typeName(l.staffLeaveTypeId)}</TableCell>
                        <TableCell className="text-sm tabular-nums">
                          {dateKeyOf(l.startDate) === dateKeyOf(l.endDate)
                            ? prettyDate(l.startDate)
                            : `${prettyDate(l.startDate)} – ${prettyDate(l.endDate)}`}
                        </TableCell>
                        <TableCell className="text-sm tabular-nums">{l.amountDay}</TableCell>
                        <TableCell className="max-w-[260px] text-sm normal-case text-muted-foreground">
                          <span className="line-clamp-2" title={l.reason ?? undefined}>
                            {l.reason || "-"}
                          </span>
                        </TableCell>
                        <TableCell>
                          <span
                            className={cn(
                              "inline-flex rounded px-2 py-0.5 text-xs font-medium",
                              TONE[status?.tone ?? "muted"]
                            )}
                          >
                            {status?.label ?? `Unknown status (${l.staffLeaveStatusId})`}
                          </span>
                        </TableCell>
                        <TableCell className="text-xs normal-case text-muted-foreground">
                          {l.reviewedBy ? (
                            <>
                              <div className="text-foreground">{l.reviewedBy}</div>
                              <div>{formatDateTime(l.reviewedDate)}</div>
                            </>
                          ) : (
                            "-"
                          )}
                        </TableCell>
                        <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Row actions">
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onClick={() => setDialog({ kind: "view", leave: l })}>
                                <Eye className="mr-2 h-4 w-4" />
                                View
                              </DropdownMenuItem>
                              {perm.canEdit && pending && (
                                <>
                                  <DropdownMenuItem onClick={() => setDialog({ kind: "edit", leave: l })}>
                                    <Pencil className="mr-2 h-4 w-4" />
                                    Edit
                                  </DropdownMenuItem>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem onClick={() => setDialog({ kind: "review", leave: l, action: "approve" })}>
                                    <Check className="mr-2 h-4 w-4 text-success" />
                                    Approve
                                  </DropdownMenuItem>
                                  <DropdownMenuItem onClick={() => setDialog({ kind: "review", leave: l, action: "reject" })}>
                                    <X className="mr-2 h-4 w-4 text-destructive" />
                                    Reject
                                  </DropdownMenuItem>
                                </>
                              )}
                              {perm.canDelete && (
                                <>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem
                                    onClick={() => setDialog({ kind: "delete", leave: l })}
                                    className="text-destructive focus:text-destructive"
                                  >
                                    <Trash2 className="mr-2 h-4 w-4" />
                                    Delete
                                  </DropdownMenuItem>
                                </>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {total > 0 && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 px-1">
              <div className="text-sm text-muted-foreground">
                Showing {(page - 1) * PER_PAGE + 1} to {Math.min(page * PER_PAGE, total)} of {total} leave
                {total === 1 ? "" : "s"}
              </div>
              {totalPages > 1 && (
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="sm" onClick={() => setPage((p) => p - 1)} disabled={page <= 1}>
                    <ChevronLeft className="h-4 w-4" />
                    Previous
                  </Button>
                  <span className="px-2 text-sm">
                    Page <span className="font-medium">{page}</span>{" "}
                    <span className="text-muted-foreground">of {totalPages}</span>
                  </span>
                  <Button variant="outline" size="sm" onClick={() => setPage((p) => p + 1)} disabled={page >= totalPages}>
                    Next
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Add / edit / view */}
      <Dialog
        open={dialog.kind === "add" || dialog.kind === "edit" || dialog.kind === "view"}
        onOpenChange={(o) => !o && !upsert.isPending && close()}
      >
        <DialogContent className="sm:max-w-[560px]">
          {(dialog.kind === "add" || dialog.kind === "edit" || dialog.kind === "view") && (
            <LeaveFormDialog
              key={dialog.kind === "add" ? "add" : `${dialog.kind}-${dialog.leave.id}`}
              mode={dialog.kind}
              item={dialog.kind === "add" ? null : dialog.leave}
              staffOptions={staffOptions}
              leaveTypeOptions={leaveTypeOptions}
              staffName={dialog.kind === "add" ? undefined : staffName(dialog.leave.staffId)}
              leaveTypeName={dialog.kind === "add" ? undefined : typeName(dialog.leave.staffLeaveTypeId)}
              isSaving={upsert.isPending}
              onClose={close}
              onSubmit={handleSave}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Approve / reject */}
      <Dialog open={dialog.kind === "review"} onOpenChange={(o) => !o && !upsert.isPending && close()}>
        <DialogContent className="sm:max-w-[460px]">
          {dialog.kind === "review" && (
            <>
              <DialogHeader>
                <DialogTitle>{REVIEW[dialog.action].title}</DialogTitle>
                <DialogDescription>
                  {staffName(dialog.leave.staffId)} · {typeName(dialog.leave.staffLeaveTypeId)} ·{" "}
                  {prettyDate(dialog.leave.startDate)}
                  {dateKeyOf(dialog.leave.startDate) !== dateKeyOf(dialog.leave.endDate) &&
                    ` – ${prettyDate(dialog.leave.endDate)}`}{" "}
                  ({dialog.leave.amountDay} day{dialog.leave.amountDay === 1 ? "" : "s"})
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-2 py-2">
                <Label htmlFor="review-note">Note</Label>
                <Textarea
                  id="review-note"
                  rows={3}
                  maxLength={500}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Optional"
                />
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={close} disabled={upsert.isPending}>
                  Back
                </Button>
                <Button
                  color={dialog.action === "approve" ? "success" : "destructive"}
                  onClick={handleReview}
                  disabled={upsert.isPending}
                >
                  {upsert.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {REVIEW[dialog.action].button}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete */}
      <Dialog open={dialog.kind === "delete"} onOpenChange={(o) => !o && !remove.isPending && close()}>
        <DialogContent className="sm:max-w-[420px]">
          {dialog.kind === "delete" && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-destructive">
                  <AlertTriangle className="h-5 w-5" />
                  Delete Leave
                </DialogTitle>
              </DialogHeader>
              <p className="py-2 text-sm text-muted-foreground">
                Delete the {typeName(dialog.leave.staffLeaveTypeId).toLowerCase()} of{" "}
                <span className="font-semibold text-foreground">{staffName(dialog.leave.staffId)}</span> on{" "}
                {prettyDate(dialog.leave.startDate)}? This cannot be undone.
              </p>
              <DialogFooter>
                <Button variant="outline" onClick={close} disabled={remove.isPending}>
                  Back
                </Button>
                <Button color="destructive" onClick={handleDelete} disabled={remove.isPending}>
                  {remove.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Delete
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <ExcelImportPreviewDialog
        open={excelImport.open}
        onOpenChange={excelImport.setOpen}
        title="Import Leave"
        itemLabel={{ one: "leave", many: "leaves" }}
        fileName={excelImport.fileName}
        preview={excelImport.preview}
        columns={IMPORT_COLUMNS}
        onImport={importLeaves}
        onImported={() => queryClient.invalidateQueries({ queryKey: timeLeaveKeys.leaves })}
      />
      {autoRoster.dialog}
    </div>
  );
};

export default LeavePage;
