"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Eye,
  Loader2,
  MoreHorizontal,
  Network,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PermissionActionGuard } from "@/components/partials/auth/PermissionActionGuard";
import { useMenuPermission } from "@/hooks/use-menu-permission";
import { MENU } from "@/lib/permission-codes";
import { usePathname, useRouter } from "@/i18n/routing";
import {
  toMappingUpsertRequest,
  type MappingRef,
  type StaffDepartmentMapping,
  type StaffDepartmentMappingFormValues,
  type StaffDepartmentMappingResponse,
} from "@/lib/api/master/staff-department-mapping";
import {
  useDeleteStaffDepartmentMapping,
  useStaffDepartmentMappingById,
  useStaffDepartmentMappings,
  useUpsertStaffDepartmentMapping,
} from "@/lib/api/master/staff-department-mapping.hooks";
import { formatDateTime } from "../_components/CodeNameMasterFormDialog";
import MappingFormDialog from "./components/MappingFormDialog";
import OrgChartDialog from "./components/OrgChartDialog";
import OptionCombobox, { type IdOption } from "./components/OptionCombobox";
import { refLabel, useMappingOptions } from "./components/useMappingOptions";

type DialogMode = "closed" | "add" | "view" | "edit" | "confirm-delete";
type AmoFilter = "all" | "yes" | "no";

const MENU_CODE = MENU.MASTER_DATA_STAFF_DEPARTMENT_MAPPING;
const PER_PAGE = 10;
const COLUMNS = 8;

const isSuccess = (res?: StaffDepartmentMappingResponse) =>
  !!res && !res.error && (res.message?.toLowerCase() === "success" || !!res.responseData);

/** Name of a linked row: the joined object if the API sent it, else the master list */
const linkedName = (id: number | null, ref: MappingRef | null | undefined, names: Map<number, string>) =>
  refLabel(ref) || (id !== null && id !== undefined ? names.get(id) ?? `ID ${id}` : "");

const toNames = (options: IdOption[]) => new Map(options.map((o) => [o.id, o.label]));

/** Master fields a link from Company / AMO145 setup may filter by (?field=&id=&label=) */
const LINK_FIELDS = [
  "staffUnitId",
  "staffDivisionId",
  "staffDepartmentId",
  "staffDepartmentPositionId",
  "staffJobTitleId",
  "staffDepartmentPositionLevelId",
  "staffDepartmentAmo145Id",
  "staffDepartmentPositionAmo145Id",
  "staffDepartmentPositionLevelAmo145Id",
] as const satisfies readonly (keyof StaffDepartmentMapping)[];
type LinkField = (typeof LINK_FIELDS)[number];
type LinkFilter = { field: LinkField; id: number; label: string };

const readLinkFilter = (params: URLSearchParams): LinkFilter | null => {
  const field = params.get("field");
  const id = Number(params.get("id"));
  if (!LINK_FIELDS.includes(field as LinkField) || !Number.isInteger(id) || id <= 0) return null;
  return { field: field as LinkField, id, label: params.get("label")?.trim() || `ID ${id}` };
};

const StaffDepartmentMappingContent = () => {
  const perm = useMenuPermission(MENU_CODE);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const linkKey = searchParams.toString();
  const [linkFilter, setLinkFilter] = useState<LinkFilter | null>(() => readLinkFilter(searchParams));
  // Follow a new link while the page is open
  useEffect(() => setLinkFilter(readLinkFilter(new URLSearchParams(linkKey))), [linkKey]);

  const [searchTerm, setSearchTerm] = useState("");
  const [departmentId, setDepartmentId] = useState<number | null>(null);
  const [amoFilter, setAmoFilter] = useState<AmoFilter>("all");
  const [page, setPage] = useState(1);
  const [dialogMode, setDialogMode] = useState<DialogMode>("closed");
  const [selected, setSelected] = useState<StaffDepartmentMapping | null>(null);
  const [chartOpen, setChartOpen] = useState(false);

  const formOpen = dialogMode === "add" || dialogMode === "edit" || dialogMode === "view";

  const { data, isLoading, error, refetch, isFetching } = useStaffDepartmentMappings();
  const options = useMappingOptions();
  const detail = useStaffDepartmentMappingById(selected?.id ?? 0, dialogMode === "view" || dialogMode === "edit");
  const upsertMutation = useUpsertStaffDepartmentMapping();
  const deleteMutation = useDeleteStaffDepartmentMapping();

  // One display row per mapping, with the linked names resolved once for the table and the search
  const rows = useMemo(() => {
    const units = toNames(options.units);
    const divisions = toNames(options.divisions);
    const jobTitles = toNames(options.jobTitles);
    const departments = toNames(options.departments);
    const positions = toNames(options.positions);
    const levels = toNames(options.levels);
    const amoDepartments = toNames(options.amoDepartments);
    const amoPositions = toNames(options.amoPositions);
    const amoLevels = toNames(options.amoLevels);

    return (data?.responseData ?? [])
      .filter((m) => m.isdelete !== true)
      .map((m) => {
        const row = {
          item: m,
          unit: linkedName(m.staffUnitId, m.staffUnitObj, units),
          division: linkedName(m.staffDivisionId, m.staffDivisionObj, divisions),
          jobTitle: linkedName(m.staffJobTitleId, m.staffJobTitleObj, jobTitles),
          department: linkedName(m.staffDepartmentId, m.staffDepartmentObj, departments),
          // Position Display first; mappings saved before it existed fall back to the Position master
          position:
            m.displayPosition?.trim() ||
            linkedName(m.staffDepartmentPositionId, m.staffDepartmentPositionObj, positions),
          level: linkedName(m.staffDepartmentPositionLevelId, m.staffDepartmentPositionLevelObj, levels),
          amoDepartment: linkedName(m.staffDepartmentAmo145Id, m.staffDepartmentAmo145Obj, amoDepartments),
          amoPosition: linkedName(
            m.staffDepartmentPositionAmo145Id,
            m.staffDepartmentPositionAmo145Obj,
            amoPositions
          ),
          amoLevel: linkedName(
            m.staffDepartmentPositionLevelAmo145Id,
            m.staffDepartmentPositionLevelAmo145Obj,
            amoLevels
          ),
          reportsTo: linkedName(
            m.staffDepartmentPositionAmo145IdReportTo,
            m.staffDepartmentPositionAmo145IdReportToObj,
            amoPositions
          ),
        };
        const { item, ...names } = row;
        return { ...row, text: [item.positionId ?? "", ...Object.values(names)].join(" ").toLowerCase() };
      });
  }, [
    data,
    options.units,
    options.divisions,
    options.jobTitles,
    options.departments,
    options.positions,
    options.levels,
    options.amoDepartments,
    options.amoPositions,
    options.amoLevels,
  ]);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (!q || r.text.includes(q)) &&
        (departmentId === null || r.item.staffDepartmentId === departmentId) &&
        (amoFilter === "all" || r.item.isAmo145 === (amoFilter === "yes")) &&
        (linkFilter === null || r.item[linkFilter.field] === linkFilter.id)
    );
  }, [rows, searchTerm, departmentId, amoFilter, linkFilter]);

  const hasFilter = !!searchTerm.trim() || departmentId !== null || amoFilter !== "all" || linkFilter !== null;
  const totalPages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const pageRows = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE);

  // Back to page 1 on a new filter; step back if the last row of a page was deleted
  useEffect(() => setPage(1), [searchTerm, departmentId, amoFilter, linkFilter]);
  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const clearLinkFilter = () => {
    setLinkFilter(null);
    if (linkKey) router.replace(pathname);
  };

  const clearFilters = () => {
    setSearchTerm("");
    setDepartmentId(null);
    setAmoFilter("all");
    clearLinkFilter();
  };

  // ─── Dialog handlers ───

  const openAdd = () => {
    if (!perm.canCreate) return;
    setSelected(null);
    setDialogMode("add");
  };
  const openView = (item: StaffDepartmentMapping) => {
    setSelected(item);
    setDialogMode("view");
  };
  const openEdit = (item: StaffDepartmentMapping) => {
    if (!perm.canEdit) return;
    setSelected(item);
    setDialogMode("edit");
  };
  const openDelete = (item: StaffDepartmentMapping) => {
    if (!perm.canDelete) return;
    setSelected(item);
    setDialogMode("confirm-delete");
  };
  const closeDialog = () => {
    setDialogMode("closed");
    setSelected(null);
  };

  // ─── Submit handlers ───

  const handleSave = (values: StaffDepartmentMappingFormValues) => {
    const isAdd = dialogMode === "add";
    if (isAdd ? !perm.canCreate : !perm.canEdit || !selected) return;

    upsertMutation.mutate(toMappingUpsertRequest(isAdd ? 0 : selected!.id, values), {
      onSuccess: (res) => {
        if (isSuccess(res)) {
          toast.success(isAdd ? "Department mapping added successfully" : "Department mapping updated successfully");
          closeDialog();
        } else {
          toast.error(res?.error || "Failed to save department mapping");
        }
      },
      onError: (err) => toast.error(err.message || "Failed to save department mapping"),
    });
  };

  const handleDelete = () => {
    if (!selected || !perm.canDelete) return;
    deleteMutation.mutate(selected.id, {
      onSuccess: (res) => {
        if (isSuccess(res)) {
          toast.success("Department mapping deleted successfully");
          closeDialog();
        } else {
          toast.error(res?.error || "Failed to delete department mapping");
        }
      },
      onError: (err) => toast.error(err.message || "Failed to delete department mapping"),
    });
  };

  const handleRefresh = () => {
    refetch();
    options.refetch();
  };

  return (
    <div>
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Network className="h-5 w-5" />
              Organization Chart
            </CardTitle>
            <p className="mt-1 text-sm text-muted-foreground">
              Links each Position ID to its unit, department, position and level.
            </p>
          </div>
          <div className="flex items-center gap-2" data-tour="master-data.org-chart.header-actions">
            <Button variant="outline" size="sm" onClick={handleRefresh} disabled={isFetching}>
              <RefreshCw className={`mr-2 h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setChartOpen(true)}
              disabled={isLoading || options.isLoading || !!error}
            >
              <Network className="mr-2 h-4 w-4" />
              View Chart
            </Button>
            <PermissionActionGuard menuCode={MENU_CODE} action="canCreate">
              <Button size="sm" onClick={openAdd}>
                <Plus className="mr-2 h-4 w-4" />
                Add Mapping
              </Button>
            </PermissionActionGuard>
          </div>
        </CardHeader>

        <CardContent>
          {error ? (
            <div className="py-8 text-center text-destructive">
              <p>Failed to load department mappings: {error.message}</p>
              <Button variant="outline" className="mt-4" onClick={() => refetch()}>
                Try Again
              </Button>
            </div>
          ) : (
            <>
              {options.isError && (
                <div className="mb-4 flex items-center gap-2 rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-warning" />
                  Some master lists could not be loaded, so some choices may be missing. Click Refresh to try again.
                </div>
              )}

              {/* Filters */}
              <div className="mb-4 flex flex-wrap items-end gap-3" data-tour="master-data.org-chart.filters">
                <div className="w-full sm:w-[300px]">
                  <label htmlFor="mapping-search" className="mb-1 block text-xs font-medium text-muted-foreground">
                    Search
                  </label>
                  <div className="relative">
                    <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="mapping-search"
                      placeholder="Search position ID, unit, position..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="h-9 pl-9"
                    />
                  </div>
                </div>
                <div className="w-full sm:w-[240px]">
                  <label htmlFor="mapping-filter-dept" className="mb-1 block text-xs font-medium text-muted-foreground">
                    Department
                  </label>
                  <OptionCombobox
                    id="mapping-filter-dept"
                    value={departmentId}
                    options={options.departments}
                    placeholder="All departments"
                    isLoading={options.isLoading}
                    onChange={setDepartmentId}
                  />
                </div>
                <div className="w-full sm:w-[130px]">
                  <label htmlFor="mapping-filter-amo" className="mb-1 block text-xs font-medium text-muted-foreground">
                    AMO145
                  </label>
                  <Select value={amoFilter} onValueChange={(v) => setAmoFilter(v as AmoFilter)}>
                    <SelectTrigger id="mapping-filter-amo" className="h-9">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All</SelectItem>
                      <SelectItem value="yes">Yes</SelectItem>
                      <SelectItem value="no">No</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {linkFilter && (
                  <span className="inline-flex h-9 items-center gap-1.5 rounded-md border bg-primary/5 px-3 text-sm">
                    Showing only: <span className="font-medium">{linkFilter.label}</span>
                    <button
                      type="button"
                      onClick={clearLinkFilter}
                      className="rounded-sm text-muted-foreground hover:text-foreground"
                      aria-label="Remove this filter"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </span>
                )}
                {hasFilter && (
                  <Button variant="ghost" size="sm" onClick={clearFilters} className="h-9">
                    <X className="mr-1 h-4 w-4" />
                    Clear
                  </Button>
                )}
              </div>

              {/* Table */}
              <div className="overflow-x-auto rounded-md border">
                <Table>
                  <TableHeader data-tour="master-data.org-chart.table-header">
                    <TableRow>
                      <TableHead className="w-[50px] px-3">No.</TableHead>
                      <TableHead className="min-w-[100px] px-3">Position ID</TableHead>
                      <TableHead className="min-w-[120px] px-3">Unit / Division</TableHead>
                      <TableHead className="min-w-[220px] px-3">Position / Department</TableHead>
                      <TableHead className="min-w-[120px] px-3">Level</TableHead>
                      <TableHead className="min-w-[220px] px-3">AMO145</TableHead>
                      <TableHead className="min-w-[130px] px-3">Last Updated</TableHead>
                      <TableHead className="w-[70px] px-3 text-center">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {isLoading ? (
                      Array.from({ length: 5 }).map((_, i) => (
                        <TableRow key={i}>
                          {Array.from({ length: COLUMNS }).map((__, j) => (
                            <TableCell key={j}>
                              <Skeleton className="h-4 w-full" />
                            </TableCell>
                          ))}
                        </TableRow>
                      ))
                    ) : pageRows.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={COLUMNS} className="py-10 text-center normal-case text-muted-foreground">
                          {hasFilter ? "No matching department mappings found" : "No department mappings yet"}
                        </TableCell>
                      </TableRow>
                    ) : (
                      pageRows.map((row, index) => (
                        <TableRow key={row.item.id} className="cursor-pointer" onClick={() => openView(row.item)}>
                          <TableCell className="px-3 py-2 text-muted-foreground">{(page - 1) * PER_PAGE + index + 1}</TableCell>
                          <TableCell className="px-3 py-2 normal-case">
                            <span className="inline-flex items-center rounded bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
                              {row.item.positionId || "-"}
                            </span>
                          </TableCell>
                          <TableCell className="px-3 py-2 text-sm normal-case">
                            <div>{row.unit || "-"}</div>
                            {row.division && <div className="text-xs text-muted-foreground">{row.division}</div>}
                          </TableCell>
                          <TableCell className="px-3 py-2 text-sm normal-case">
                            <div className="font-medium">{row.position || "-"}</div>
                            {row.jobTitle && row.jobTitle !== row.position && (
                              <div className="text-xs text-muted-foreground">Job title: {row.jobTitle}</div>
                            )}
                            <div className="text-xs text-muted-foreground">{row.department || "-"}</div>
                          </TableCell>
                          <TableCell className="px-3 py-2 text-sm normal-case">{row.level || "-"}</TableCell>
                          <TableCell className="px-3 py-2 text-sm normal-case">
                            {row.item.isAmo145 ? (
                              <>
                                <div className="font-medium">{row.amoPosition || "-"}</div>
                                <div className="text-xs text-muted-foreground">
                                  {[row.amoDepartment, row.amoLevel].filter(Boolean).join(" · ") || "-"}
                                </div>
                                {row.reportsTo && (
                                  <div className="text-xs text-muted-foreground">Reports to {row.reportsTo}</div>
                                )}
                              </>
                            ) : (
                              <Badge color="secondary" className="text-xs">
                                No
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="px-3 py-2 text-sm normal-case">
                            <div>{formatDateTime(row.item.updateddate || row.item.createddate)}</div>
                            {(row.item.updatedby || row.item.createdby) && (
                              <div className="text-xs text-muted-foreground">
                                {row.item.updatedby || row.item.createdby}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="px-3 py-2 text-center" onClick={(e) => e.stopPropagation()}>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Row actions">
                                  <MoreHorizontal className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem onClick={() => openView(row.item)}>
                                  <Eye className="mr-2 h-4 w-4" />
                                  View
                                </DropdownMenuItem>
                                {perm.canEdit && (
                                  <DropdownMenuItem onClick={() => openEdit(row.item)}>
                                    <Pencil className="mr-2 h-4 w-4" />
                                    Edit
                                  </DropdownMenuItem>
                                )}
                                {perm.canDelete && (
                                  <DropdownMenuItem
                                    onClick={() => openDelete(row.item)}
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

              {/* Pagination */}
              {!isLoading && filtered.length > 0 && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 px-1">
                  <div className="text-sm text-muted-foreground">
                    Showing {(page - 1) * PER_PAGE + 1} to {Math.min(page * PER_PAGE, filtered.length)} of{" "}
                    {filtered.length} record{filtered.length === 1 ? "" : "s"}
                    {hasFilter && ` (filtered from ${rows.length})`}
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

      {/* ─── Organization Chart: stays open behind the View dialog ─── */}
      <OrgChartDialog
        open={chartOpen}
        rows={rows}
        onClose={() => setChartOpen(false)}
        onSelect={openView}
        canExport={perm.canExport}
      />

      {/* ─── Add / Edit / View Dialog ─── */}
      <Dialog open={formOpen} onOpenChange={(open) => !open && !upsertMutation.isPending && closeDialog()}>
        <DialogContent className="sm:max-w-[680px]">
          {formOpen &&
            (dialogMode !== "add" && detail.isFetching ? (
              <>
                <DialogHeader>
                  <DialogTitle>Mapping Details</DialogTitle>
                  <DialogDescription>Loading details...</DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-4">
                  <Skeleton className="h-9 w-full" />
                  <Skeleton className="h-9 w-full" />
                  <Skeleton className="h-9 w-full" />
                </div>
              </>
            ) : (
              <MappingFormDialog
                key={`${dialogMode}-${selected?.id ?? 0}`}
                mode={dialogMode as "add" | "edit" | "view"}
                item={dialogMode === "add" ? null : detail.data?.responseData ?? selected}
                options={options}
                isSaving={upsertMutation.isPending}
                onClose={closeDialog}
                onSubmit={handleSave}
              />
            ))}
        </DialogContent>
      </Dialog>

      {/* ─── Delete Confirmation Dialog ─── */}
      <Dialog
        open={dialogMode === "confirm-delete"}
        onOpenChange={(open) => !open && !deleteMutation.isPending && closeDialog()}
      >
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-5 w-5" />
              Delete Mapping
            </DialogTitle>
            <DialogDescription className="pt-2">
              Are you sure you want to delete the mapping for{" "}
              <span className="font-semibold text-foreground">{selected?.positionId || `ID ${selected?.id}`}</span>?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={closeDialog} disabled={deleteMutation.isPending}>
              Cancel
            </Button>
            <Button color="destructive" onClick={handleDelete} disabled={deleteMutation.isPending}>
              {deleteMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

const StaffDepartmentMappingPage = () => (
  // useSearchParams needs a Suspense boundary so the rest of the route can prerender
  <Suspense
    fallback={
      <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" />
        Loading...
      </div>
    }
  >
    <StaffDepartmentMappingContent />
  </Suspense>
);

export default StaffDepartmentMappingPage;
