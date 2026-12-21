"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  Loader2,
  Moon,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PermissionActionGuard } from "@/components/partials/auth/PermissionActionGuard";
import { useMenuPermission } from "@/hooks/use-menu-permission";
import { MENU_REF } from "@/lib/permission-codes";
import {
  isOvernight,
  toTimeInput,
  toTimeTableUpsertRequest,
  workDaysLabel,
  type StaffTimeTable,
  type StaffTimeTableFields,
} from "@/lib/api/master/staff-time-table";
import {
  useDeleteStaffTimeTable,
  useStaffTimeTables,
  useUpsertStaffTimeTable,
} from "@/lib/api/master/staff-time-table.hooks";
import TimeTableFormDialog from "./TimeTableFormDialog";

const MENU_CODE = MENU_REF.MASTER_DATA_TIME_TABLE;
const PER_PAGE = 15;
type DialogMode = "closed" | "add" | "view" | "edit" | "delete";
type StatusFilter = "all" | "active" | "inactive";

const isSuccess = (res?: { message?: string; error?: string; responseData?: unknown }) =>
  !!res && !res.error && (res.message?.toLowerCase() === "success" || !!res.responseData);

const TimeTablePage = () => {
  const perm = useMenuPermission(MENU_CODE);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [page, setPage] = useState(1);
  const [mode, setMode] = useState<DialogMode>("closed");
  const [selected, setSelected] = useState<StaffTimeTable | null>(null);

  const { data, isLoading, error, refetch, isFetching } = useStaffTimeTables();
  const upsert = useUpsertStaffTimeTable();
  const remove = useDeleteStaffTimeTable();

  const all = useMemo(
    () =>
      (data?.responseData ?? [])
        .filter((t) => t.isdelete !== true)
        .sort((a, b) => (a.code ?? "").localeCompare(b.code ?? "")),
    [data]
  );
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return all.filter(
      (t) =>
        (status === "all" || (status === "active") === t.isActive) &&
        (!q || t.code?.toLowerCase().includes(q) || t.name?.toLowerCase().includes(q))
    );
  }, [all, search, status]);

  const totalPages = Math.max(1, Math.ceil(rows.length / PER_PAGE));
  const pageRows = rows.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  useEffect(() => setPage(1), [search, status]);
  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const otherCodes = useMemo(
    () =>
      all
        .filter((t) => mode !== "edit" || t.id !== selected?.id)
        .map((t) => t.code?.trim().toUpperCase())
        .filter(Boolean) as string[],
    [all, mode, selected]
  );

  const open = (next: DialogMode, item: StaffTimeTable | null = null) => {
    if (next === "add" && !perm.canCreate) return;
    if (next === "edit" && !perm.canEdit) return;
    if (next === "delete" && !perm.canDelete) return;
    setSelected(item);
    setMode(next);
  };
  const close = () => {
    setMode("closed");
    setSelected(null);
  };

  const handleSave = (values: StaffTimeTableFields) => {
    const isAdd = mode === "add";
    if (isAdd ? !perm.canCreate : !perm.canEdit) return;
    upsert.mutate(toTimeTableUpsertRequest(isAdd ? 0 : (selected?.id ?? 0), values), {
      onSuccess: (res) => {
        if (isSuccess(res)) {
          toast.success(isAdd ? "Time table added successfully" : "Time table updated successfully");
          close();
        } else toast.error(res?.error || "Failed to save time table");
      },
      onError: (err) => toast.error(err.message || "Failed to save time table"),
    });
  };

  const handleDelete = () => {
    if (!selected || !perm.canDelete) return;
    remove.mutate(selected.id, {
      onSuccess: (res) => {
        if (isSuccess(res)) {
          toast.success("Time table deleted successfully");
          close();
        } else toast.error(res?.error || "Failed to delete time table");
      },
      onError: (err) => toast.error(err.message || "Failed to delete time table"),
    });
  };

  return (
    <div>
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Clock className="h-5 w-5" />
              Time Tables
            </CardTitle>
            <p className="mt-1 text-sm text-muted-foreground">
              Work shifts: check-in and check-out times, rest break and work days. Used by the Shift Schedule.
            </p>
          </div>
          <div className="flex items-center gap-2" data-tour="master-data.time-table.header-actions">
            <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
              <RefreshCw className={`mr-2 h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            <PermissionActionGuard menuCode={MENU_CODE} action="canCreate">
              <Button size="sm" onClick={() => open("add")}>
                <Plus className="mr-2 h-4 w-4" />
                Add Time Table
              </Button>
            </PermissionActionGuard>
          </div>
        </CardHeader>

        <CardContent>
          {error ? (
            <div className="py-8 text-center text-destructive">
              <p>Failed to load time tables: {error.message}</p>
              <Button variant="outline" className="mt-4" onClick={() => refetch()}>
                Try Again
              </Button>
            </div>
          ) : (
            <>
              <div className="mb-4 flex flex-wrap items-end gap-3" data-tour="master-data.time-table.search">
                <div className="w-full max-w-[320px]">
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">Search</label>
                  <div className="relative">
                    <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      placeholder="Search code or name..."
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      className="h-9 pl-9"
                    />
                  </div>
                </div>
                <div className="w-[160px]">
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">Status</label>
                  <Select value={status} onValueChange={(v) => setStatus(v as StatusFilter)}>
                    <SelectTrigger className="h-9">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All</SelectItem>
                      <SelectItem value="active">Active</SelectItem>
                      <SelectItem value="inactive">Inactive</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {(search || status !== "all") && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-9"
                    onClick={() => {
                      setSearch("");
                      setStatus("all");
                    }}
                  >
                    <X className="mr-1 h-4 w-4" />
                    Clear
                  </Button>
                )}
              </div>

              <div className="overflow-x-auto rounded-md border">
                <Table>
                  <TableHeader data-tour="master-data.time-table.table-header">
                    <TableRow>
                      <TableHead className="w-[60px]">No.</TableHead>
                      <TableHead className="w-[130px]">Code</TableHead>
                      <TableHead className="min-w-[160px]">Name</TableHead>
                      <TableHead className="w-[150px]">Working Time</TableHead>
                      <TableHead className="w-[120px]">Rest</TableHead>
                      <TableHead className="w-[80px]">Hours</TableHead>
                      <TableHead className="w-[140px]">Work Days</TableHead>
                      <TableHead className="w-[110px]">Late / Early</TableHead>
                      <TableHead className="w-[90px]">Status</TableHead>
                      <TableHead className="w-[70px] text-center">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {isLoading ? (
                      Array.from({ length: 6 }).map((_, i) => (
                        <TableRow key={i}>
                          {Array.from({ length: 10 }).map((__, j) => (
                            <TableCell key={j}>
                              <Skeleton className="h-4 w-full max-w-[120px]" />
                            </TableCell>
                          ))}
                        </TableRow>
                      ))
                    ) : pageRows.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={10} className="py-10 text-center normal-case text-muted-foreground">
                          {search || status !== "all" ? "No matching time tables found" : "No time tables yet"}
                        </TableCell>
                      </TableRow>
                    ) : (
                      pageRows.map((t, i) => (
                        <TableRow key={t.id} className="cursor-pointer" onClick={() => open("view", t)}>
                          <TableCell className="text-muted-foreground">{(page - 1) * PER_PAGE + i + 1}</TableCell>
                          <TableCell>
                            <span className="inline-flex items-center rounded bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
                              {t.code}
                            </span>
                          </TableCell>
                          <TableCell className="font-medium normal-case">{t.name || "-"}</TableCell>
                          <TableCell className="whitespace-nowrap text-sm normal-case">
                            <span className="tabular-nums">
                              {toTimeInput(t.validCheckInTime)}–{toTimeInput(t.validCheckOutTime)}
                            </span>
                            {isOvernight(t.validCheckInTime, t.validCheckOutTime) && (
                              <span
                                className="ml-1.5 inline-flex items-center gap-0.5 text-xs text-muted-foreground"
                                title="Ends the next day"
                              >
                                <Moon className="h-3 w-3" />
                                +1
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-sm tabular-nums normal-case text-muted-foreground">
                            {t.startRestTime && t.endRestTime
                              ? `${toTimeInput(t.startRestTime)}–${toTimeInput(t.endRestTime)}`
                              : "-"}
                          </TableCell>
                          <TableCell className="text-sm tabular-nums">{t.workingHour}</TableCell>
                          <TableCell className="text-sm normal-case">{workDaysLabel(t)}</TableCell>
                          <TableCell className="whitespace-nowrap text-sm tabular-nums normal-case text-muted-foreground">
                            {t.allowLateMin} / {t.allowEarlyMin} min
                          </TableCell>
                          <TableCell>
                            <span
                              className={`inline-flex rounded px-2 py-0.5 text-xs font-medium ${
                                t.isActive ? "bg-success/10 text-success" : "bg-muted text-muted-foreground"
                              }`}
                            >
                              {t.isActive ? "Active" : "Inactive"}
                            </span>
                          </TableCell>
                          <TableCell className="text-center" onClick={(e) => e.stopPropagation()}>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Row actions">
                                  <MoreHorizontal className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem onClick={() => open("view", t)}>
                                  <Eye className="mr-2 h-4 w-4" />
                                  View
                                </DropdownMenuItem>
                                {perm.canEdit && (
                                  <DropdownMenuItem onClick={() => open("edit", t)}>
                                    <Pencil className="mr-2 h-4 w-4" />
                                    Edit
                                  </DropdownMenuItem>
                                )}
                                {perm.canDelete && (
                                  <DropdownMenuItem
                                    onClick={() => open("delete", t)}
                                    className="text-destructive focus:text-destructive"
                                  >
                                    <Trash2 className="mr-2 h-4 w-4" />
                                    Delete
                                  </DropdownMenuItem>
                                )}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>

              {!isLoading && rows.length > 0 && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 px-1">
                  <div className="text-sm text-muted-foreground">
                    Showing {(page - 1) * PER_PAGE + 1} to {Math.min(page * PER_PAGE, rows.length)} of {rows.length}{" "}
                    time table{rows.length === 1 ? "" : "s"}
                    {rows.length !== all.length && ` (filtered from ${all.length})`}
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
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setPage((p) => p + 1)}
                        disabled={page >= totalPages}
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

      <Dialog
        open={mode === "add" || mode === "edit" || mode === "view"}
        onOpenChange={(o) => !o && !upsert.isPending && close()}
      >
        <DialogContent className="sm:max-w-[620px]">
          {(mode === "add" || mode === "edit" || mode === "view") && (
            <TimeTableFormDialog
              key={`${mode}-${selected?.id ?? 0}`}
              mode={mode}
              item={selected}
              isSaving={upsert.isPending}
              existingCodes={otherCodes}
              onClose={close}
              onSubmit={handleSave}
            />
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={mode === "delete"} onOpenChange={(o) => !o && !remove.isPending && close()}>
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-5 w-5" />
              Delete Time Table
            </DialogTitle>
          </DialogHeader>
          <p className="py-2 text-sm text-muted-foreground">
            Delete{" "}
            <span className="font-semibold text-foreground">
              {selected?.code} — {selected?.name}
            </span>
            ? Shifts already assigned with this code keep the code, but it will no longer have times. To stop using
            it without losing its times, set it to Inactive instead.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={close} disabled={remove.isPending}>
              Cancel
            </Button>
            <Button color="destructive" onClick={handleDelete} disabled={remove.isPending}>
              {remove.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default TimeTablePage;
