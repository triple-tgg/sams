"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Building2, ExternalLink, Loader2, Network, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { useMenuPermission } from "@/hooks/use-menu-permission";
import type { MenuCodeRef } from "@/lib/permission-codes";
import type { CodeNameMasterApi, CodeNameMasterItem, CodeNameMasterResponse } from "@/lib/api/master/code-name-master";
import {
  useCodeNameMasterById,
  useCodeNameMasterList,
  useDeleteCodeNameMaster,
  useUpsertCodeNameMaster,
} from "@/lib/api/master/code-name-master.hooks";
import { departmentMappings, type OrganizationKind } from "@/lib/api/master/organization-setup";
import type { StaffDepartmentMapping } from "@/lib/api/master/staff-department-mapping";
import { chiefsByDepartment } from "@/lib/api/master/department-chiefs";
import { useDepartmentChiefs } from "@/lib/api/master/department-chiefs.hooks";
import { useStaffListForImport } from "@/lib/api/hooks/useStaffListForImport";
import CodeNameMasterFormDialog, { formatDateTime, type CodeNameFormValues } from "../CodeNameMasterFormDialog";
import DepartmentChiefsSection, { chiefLabel } from "./DepartmentChiefsSection";

type Props = {
  kind: OrganizationKind;
  api: CodeNameMasterApi;
  menuCode: MenuCodeRef;
  /** Live Organization Chart rows per department id, for the counts in the list */
  positionCounts: Map<number, number>;
  countsLoading: boolean;
  /** Open the Organization Chart filtered to one department */
  onOpenChart: (department: CodeNameMasterItem) => void;
};

type DialogMode = "closed" | "add" | "edit" | "confirm-delete";

const isSuccess = (res?: CodeNameMasterResponse) =>
  !!res && !res.error && (res.message?.toLowerCase() === "success" || !!res.responseData);

const name = (ref?: { name?: string | null; code?: string | null } | null) => ref?.name || ref?.code || "-";

/** Company position as the Organization Chart names it: Position Display, else the Position master */
const companyPosition = (m: StaffDepartmentMapping) => m.displayPosition?.trim() || name(m.staffDepartmentPositionObj);

/** Columns of the positions table: what a reader of each organization needs to see. */
const COLUMNS: Record<OrganizationKind, Array<{ header: string; cell: (m: StaffDepartmentMapping) => string }>> = {
  company: [
    { header: "Position", cell: companyPosition },
    { header: "Level", cell: (m) => name(m.staffDepartmentPositionLevelObj) },
    { header: "Unit", cell: (m) => name(m.staffUnitObj) },
    { header: "AMO145 Position", cell: (m) => (m.isAmo145 ? name(m.staffDepartmentPositionAmo145Obj) : "-") },
  ],
  amo145: [
    { header: "AMO145 Position", cell: (m) => name(m.staffDepartmentPositionAmo145Obj) },
    { header: "AMO145 Level", cell: (m) => name(m.staffDepartmentPositionLevelAmo145Obj) },
    { header: "Reports To", cell: (m) => name(m.staffDepartmentPositionAmo145IdReportToObj) },
    { header: "Company Position", cell: companyPosition },
  ],
};

/**
 * Departments of one organization: the list on the left, the selected
 * department on the right with the positions the Organization Chart puts in it.
 * Departments are edited here; their positions only in the Organization Chart.
 */
export default function DepartmentsPanel({ kind, api, menuCode, positionCounts, countsLoading, onOpenChart }: Props) {
  const perm = useMenuPermission(menuCode);
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [dialogMode, setDialogMode] = useState<DialogMode>("closed");

  const { data, isLoading, error, refetch } = useCodeNameMasterList(api);
  const { data: detailData, isLoading: detailLoading, isFetching: detailFetching } = useCodeNameMasterById(
    api,
    selectedId ?? 0,
    selectedId !== null
  );
  const upsertMutation = useUpsertCodeNameMaster(api);
  const deleteMutation = useDeleteCodeNameMaster(api);

  // Department chiefs exist for Company departments only
  const hasChiefs = kind === "company";
  const { data: chiefData, isLoading: chiefsLoading } = useDepartmentChiefs(hasChiefs);
  const { allStaff, isLoading: staffLoading } = useStaffListForImport(hasChiefs);
  const chiefs = useMemo(() => chiefsByDepartment(chiefData?.responseData), [chiefData]);
  const staffById = useMemo(() => new Map(allStaff.map((s) => [s.id, s])), [allStaff]);

  const departments = useMemo(
    () =>
      (data?.responseData ?? [])
        .filter((d) => d.isdelete !== true)
        .sort((a, b) => (a.name || a.code).localeCompare(b.name || b.code)),
    [data]
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return departments;
    return departments.filter((d) => d.code?.toLowerCase().includes(q) || d.name?.toLowerCase().includes(q));
  }, [departments, search]);

  // Keep a department selected: the first one, or the next one after a delete
  useEffect(() => {
    if (departments.length === 0) {
      if (selectedId !== null) setSelectedId(null);
    } else if (selectedId === null || !departments.some((d) => d.id === selectedId)) {
      setSelectedId(departments[0].id);
    }
  }, [departments, selectedId]);

  const listItem = departments.find((d) => d.id === selectedId) ?? null;
  const detail = detailData?.responseData ?? null;
  const selected = detail && detail.id === selectedId ? detail : listItem;
  const mappings = detail && detail.id === selectedId ? departmentMappings(detail) : [];
  const usedCount = selectedId !== null ? positionCounts.get(selectedId) ?? mappings.length : 0;
  const selectedChiefs = selectedId !== null ? chiefs.get(selectedId) ?? [] : [];
  const blockDelete = usedCount > 0 || selectedChiefs.length > 0;

  const otherCodes = useMemo(
    () =>
      departments
        .filter((d) => dialogMode !== "edit" || d.id !== selectedId)
        .map((d) => d.code?.trim().toUpperCase())
        .filter(Boolean),
    [departments, dialogMode, selectedId]
  );

  const close = () => setDialogMode("closed");

  const handleSave = (values: CodeNameFormValues) => {
    const isAdd = dialogMode === "add";
    if (isAdd ? !perm.canCreate : !perm.canEdit) return;
    upsertMutation.mutate(
      { id: isAdd ? 0 : selectedId ?? 0, ...values },
      {
        onSuccess: (res) => {
          if (!isSuccess(res)) {
            toast.error(res?.error || "Failed to save department");
            return;
          }
          toast.success(isAdd ? "Department added successfully" : "Department updated successfully");
          // The API answers an add with the new id
          if (isAdd && typeof res?.responseData === "number") setSelectedId(res.responseData);
          close();
        },
        onError: (err) => toast.error(err.message || "Failed to save department"),
      }
    );
  };

  const handleDelete = () => {
    if (!selected || !perm.canDelete || blockDelete) return;
    deleteMutation.mutate(
      { id: selected.id },
      {
        onSuccess: (res) => {
          if (!isSuccess(res)) {
            toast.error(res?.error || "Failed to delete department");
            return;
          }
          toast.success("Department deleted successfully");
          setSelectedId(null);
          close();
        },
        onError: (err) => toast.error(err.message || "Failed to delete department"),
      }
    );
  };

  if (error) {
    return (
      <div className="text-center py-8 text-destructive">
        <p>Failed to load departments: {error.message}</p>
        <Button variant="outline" className="mt-4" onClick={() => refetch()}>
          Try Again
        </Button>
      </div>
    );
  }

  const columns = COLUMNS[kind];

  return (
    <>
      <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] border rounded-md overflow-hidden min-h-[520px]">
        {/* ─── Department list ─── */}
        <div className="border-b lg:border-b-0 lg:border-r flex flex-col">
          <div className="p-3 border-b space-y-2" data-tour="master-data.organization.departments">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search departments..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-9 pl-9"
              />
            </div>
            {perm.canCreate && (
              <Button size="sm" className="w-full" onClick={() => setDialogMode("add")}>
                <Plus className="h-4 w-4 mr-2" />
                Add Department
              </Button>
            )}
          </div>
          <div className="flex-1 overflow-y-auto max-h-[600px] p-2">
            {isLoading ? (
              Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-9 w-full mb-1" />)
            ) : visible.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">
                {search ? "No matching departments" : "No departments yet"}
              </p>
            ) : (
              visible.map((d) => {
                const count = positionCounts.get(d.id) ?? 0;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setSelectedId(d.id)}
                    className={cn(
                      "w-full flex items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm transition-colors",
                      d.id === selectedId ? "bg-primary/10 text-primary font-medium" : "hover:bg-muted"
                    )}
                  >
                    <span className="font-mono text-xs text-muted-foreground w-12 shrink-0 truncate">{d.code}</span>
                    <span className="flex-1 min-w-0">
                      <span className="block truncate">{d.name}</span>
                      {hasChiefs && (chiefs.get(d.id)?.length ?? 0) > 0 && (
                        <span className="block truncate text-xs font-normal text-muted-foreground">
                          {chiefs
                            .get(d.id)!
                            .map((c) => chiefLabel(c.staffId, staffById))
                            .join(", ")}
                        </span>
                      )}
                    </span>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2 py-0.5 text-xs",
                        count > 0 ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
                      )}
                      title={`${count} position${count === 1 ? "" : "s"} in the Organization Chart`}
                    >
                      {countsLoading ? "…" : count}
                    </span>
                  </button>
                );
              })
            )}
          </div>
          <div className="border-t px-3 py-2 text-xs text-muted-foreground">
            {departments.length} department{departments.length === 1 ? "" : "s"}
          </div>
        </div>

        {/* ─── Selected department ─── */}
        <div className="p-5 min-w-0">
          {!selected ? (
            <div className="h-full flex flex-col items-center justify-center text-center text-muted-foreground py-16">
              <Building2 className="h-10 w-10 mb-3 opacity-40" />
              <p className="text-sm">{isLoading ? "Loading…" : "Add a department to get started"}</p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="h-10 w-10 shrink-0 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                    <Building2 className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-lg font-semibold">{selected.name}</h3>
                      <span className="rounded border px-1.5 py-0.5 text-xs font-mono">{selected.code}</span>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {selected.description || "No description"}
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      Updated {formatDateTime(selected.updateddate || selected.createddate)}
                      {(selected.updatedby || selected.createdby) && ` by ${selected.updatedby || selected.createdby}`}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {perm.canEdit && (
                    <Button variant="outline" size="sm" onClick={() => setDialogMode("edit")}>
                      <Pencil className="h-4 w-4 mr-2" />
                      Edit
                    </Button>
                  )}
                  {perm.canDelete && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="text-destructive"
                      onClick={() => setDialogMode("confirm-delete")}
                    >
                      <Trash2 className="h-4 w-4 mr-2" />
                      Delete
                    </Button>
                  )}
                </div>
              </div>

              {hasChiefs && (
                <DepartmentChiefsSection
                  department={selected}
                  chiefs={selectedChiefs}
                  chiefsLoading={chiefsLoading}
                  staffById={staffById}
                  staffLoading={staffLoading}
                  canAdd={perm.canCreate}
                  canRemove={perm.canDelete}
                />
              )}

              <div className="border-t pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <h4 className="text-sm font-semibold">
                      Positions in this department {detailLoading ? "" : `(${mappings.length})`}
                    </h4>
                    <p className="text-xs text-muted-foreground">
                      From the Organization Chart. Add or move positions there.
                    </p>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => onOpenChart(selected)}>
                    <Network className="h-4 w-4 mr-2" />
                    Open in Organization Chart
                    <ExternalLink className="h-3.5 w-3.5 ml-1.5" />
                  </Button>
                </div>

                <div className="rounded-md border overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-[110px]">Position ID</TableHead>
                        {columns.map((c) => (
                          <TableHead key={c.header} className="min-w-[140px]">
                            {c.header}
                          </TableHead>
                        ))}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {detailLoading || (detailFetching && mappings.length === 0) ? (
                        Array.from({ length: 3 }).map((_, i) => (
                          <TableRow key={i}>
                            {Array.from({ length: columns.length + 1 }).map((__, j) => (
                              <TableCell key={j}>
                                <Skeleton className="h-4 w-24" />
                              </TableCell>
                            ))}
                          </TableRow>
                        ))
                      ) : mappings.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={columns.length + 1} className="normal-case text-center py-8 text-muted-foreground">
                            No positions in this department yet
                          </TableCell>
                        </TableRow>
                      ) : (
                        mappings.map((m) => (
                          <TableRow key={m.id}>
                            <TableCell>
                              <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-primary/10 text-primary">
                                {m.positionId || "-"}
                              </span>
                            </TableCell>
                            {columns.map((c) => (
                              <TableCell key={c.header} className="text-sm normal-case">
                                {c.cell(m)}
                              </TableCell>
                            ))}
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ─── Add / Edit ─── */}
      <Dialog
        open={dialogMode === "add" || dialogMode === "edit"}
        onOpenChange={(open) => !open && !upsertMutation.isPending && close()}
      >
        <DialogContent className="sm:max-w-[480px]">
          {(dialogMode === "add" || dialogMode === "edit") && (
            <CodeNameMasterFormDialog
              mode={dialogMode}
              entityLabel="Department"
              icon={Building2}
              item={dialogMode === "add" ? null : selected}
              isSaving={upsertMutation.isPending}
              existingCodes={otherCodes}
              onClose={close}
              onSubmit={handleSave}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* ─── Delete ─── */}
      <Dialog
        open={dialogMode === "confirm-delete"}
        onOpenChange={(open) => !open && !deleteMutation.isPending && close()}
      >
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-5 w-5" />
              Delete Department
            </DialogTitle>
          </DialogHeader>
          {blockDelete ? (
            <p className="text-sm text-muted-foreground py-2">
              <span className="font-semibold text-foreground">
                {selected?.code} — {selected?.name}
              </span>{" "}
              cannot be deleted:{" "}
              {[
                usedCount > 0 &&
                  `${usedCount} position${usedCount === 1 ? " uses" : "s use"} it in the Organization Chart (move or remove them there)`,
                selectedChiefs.length > 0 &&
                  `it has ${selectedChiefs.length} department chief${selectedChiefs.length === 1 ? "" : "s"} (remove them first)`,
              ]
                .filter(Boolean)
                .join(", and ")}
              .
            </p>
          ) : (
            <p className="text-sm text-muted-foreground py-2">
              Are you sure you want to delete{" "}
              <span className="font-semibold text-foreground">
                {selected?.code} — {selected?.name}
              </span>
              ? This action cannot be undone.
            </p>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={close} disabled={deleteMutation.isPending}>
              {blockDelete ? "Close" : "Cancel"}
            </Button>
            <Button
              color="destructive"
              onClick={handleDelete}
              disabled={deleteMutation.isPending || blockDelete || countsLoading || (hasChiefs && chiefsLoading)}
            >
              {deleteMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
