"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Eye,
  Loader2,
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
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
import { PermissionActionGuard } from "@/components/partials/auth/PermissionActionGuard";
import { useMenuPermission } from "@/hooks/use-menu-permission";
import type { MenuCodeRef } from "@/lib/permission-codes";
import {
  useCodeNameMasterById,
  useCodeNameMasterList,
  useDeleteCodeNameMaster,
  useUpsertCodeNameMaster,
} from "@/lib/api/master/code-name-master.hooks";
import type {
  CodeNameMasterApi,
  CodeNameMasterItem,
  CodeNameMasterResponse,
} from "@/lib/api/master/code-name-master";
import CodeNameMasterFormDialog, {
  formatDateTime,
  toLowerLabel,
  type CodeNameFormValues,
} from "./CodeNameMasterFormDialog";

export type CodeNameMasterPageProps = {
  /** Menu code that guards the page and its buttons */
  menuCode: MenuCodeRef;
  api: CodeNameMasterApi;
  /** Singular entity name in title case, e.g. "Staff Unit" */
  entityLabel: string;
  /** Plural page title, e.g. "Staff Units" */
  title: string;
  subtitle: string;
  icon: LucideIcon;
  codePlaceholder?: string;
  namePlaceholder?: string;
  /** Render inside another page (e.g. a tab): no card frame, no title, the subtitle beside the buttons */
  embedded?: boolean;
  /** Extra column counting where each row is used; rows in use cannot be deleted */
  usage?: {
    header: string;
    count: (item: CodeNameMasterItem) => number;
    /** Text of the count, e.g. "3 positions" */
    label: (count: number) => string;
    /** Why a used row cannot be deleted */
    blockedReason: (count: number) => string;
    /** Open where the row is used */
    onOpen?: (item: CodeNameMasterItem) => void;
    isLoading?: boolean;
  };
};

type DialogMode = "closed" | "add" | "view" | "edit" | "confirm-delete";

const PER_PAGE = 10;

const isSuccess = (res?: CodeNameMasterResponse) =>
  !!res && !res.error && (res.message?.toLowerCase() === "success" || !!res.responseData);

/**
 * List / add / view / edit / delete page for a master table that only holds
 * code, name and description. Used by the Organization masters.
 */
const CodeNameMasterPage = ({
  menuCode,
  api,
  entityLabel,
  title,
  subtitle,
  icon: Icon,
  codePlaceholder,
  namePlaceholder,
  embedded = false,
  usage,
}: CodeNameMasterPageProps) => {
  const perm = useMenuPermission(menuCode);
  const lower = toLowerLabel(entityLabel);
  const lowerPlural = toLowerLabel(title);

  const [searchTerm, setSearchTerm] = useState("");
  const [page, setPage] = useState(1);
  const [dialogMode, setDialogMode] = useState<DialogMode>("closed");
  const [selected, setSelected] = useState<CodeNameMasterItem | null>(null);

  const { data, isLoading, error, refetch, isFetching } = useCodeNameMasterList(api);
  const { data: detailData, isLoading: isLoadingDetail } = useCodeNameMasterById(
    api,
    selected?.id ?? 0,
    dialogMode === "view" || dialogMode === "edit"
  );
  const upsertMutation = useUpsertCodeNameMaster(api);
  const deleteMutation = useDeleteCodeNameMaster(api);

  const allItems = useMemo(
    () => (data?.responseData ?? []).filter((v) => v.isdelete !== true),
    [data]
  );

  const items = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return allItems;
    return allItems.filter(
      (v) =>
        v.code?.toLowerCase().includes(q) ||
        v.name?.toLowerCase().includes(q) ||
        v.description?.toLowerCase().includes(q)
    );
  }, [allItems, searchTerm]);

  const totalPages = Math.max(1, Math.ceil(items.length / PER_PAGE));
  const pageItems = items.slice((page - 1) * PER_PAGE, page * PER_PAGE);

  // Reset to page 1 on new search; step back if the last row of a page was deleted
  useEffect(() => setPage(1), [searchTerm]);
  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const detailItem = detailData?.responseData ?? selected;

  // Codes used by other rows, for the duplicate check in the form
  const otherCodes = useMemo(
    () =>
      allItems
        .filter((v) => dialogMode !== "edit" || v.id !== selected?.id)
        .map((v) => v.code?.trim().toUpperCase())
        .filter(Boolean),
    [allItems, dialogMode, selected]
  );

  // ─── Dialog handlers ───

  const openAdd = () => {
    if (!perm.canCreate) return;
    setSelected(null);
    setDialogMode("add");
  };
  const openView = (item: CodeNameMasterItem) => {
    setSelected(item);
    setDialogMode("view");
  };
  const openEdit = (item: CodeNameMasterItem) => {
    if (!perm.canEdit) return;
    setSelected(item);
    setDialogMode("edit");
  };
  const openDelete = (item: CodeNameMasterItem) => {
    if (!perm.canDelete) return;
    setSelected(item);
    setDialogMode("confirm-delete");
  };
  const closeDialog = () => {
    setDialogMode("closed");
    setSelected(null);
  };

  // ─── Submit handlers ───

  const handleSave = (values: CodeNameFormValues) => {
    const isAdd = dialogMode === "add";
    if (isAdd ? !perm.canCreate : !perm.canEdit) return;

    upsertMutation.mutate(
      { id: isAdd ? 0 : selected?.id ?? 0, ...values },
      {
        onSuccess: (res) => {
          if (isSuccess(res)) {
            toast.success(isAdd ? `${entityLabel} added successfully` : `${entityLabel} updated successfully`);
            closeDialog();
          } else {
            toast.error(res?.error || `Failed to save ${lower}`);
          }
        },
        onError: (err) => toast.error(err.message || `Failed to save ${lower}`),
      }
    );
  };

  const handleDelete = () => {
    if (!selected || !perm.canDelete) return;
    if (usage && (usage.isLoading || usage.count(selected) > 0)) return;
    deleteMutation.mutate(
      { id: selected.id },
      {
        onSuccess: (res) => {
          if (isSuccess(res)) {
            toast.success(`${entityLabel} deleted successfully`);
            closeDialog();
          } else {
            toast.error(res?.error || `Failed to delete ${lower}`);
          }
        },
        onError: (err) => toast.error(err.message || `Failed to delete ${lower}`),
      }
    );
  };

  const usedCount = selected && usage ? usage.count(selected) : 0;
  const columnCount = usage ? 7 : 6;

  return (
    <div>
      <Card className={embedded ? "border-0 shadow-none" : undefined}>
        <CardHeader className={`flex flex-row flex-wrap items-center justify-between gap-2 ${embedded ? "px-0 pt-0" : ""}`}>
          {embedded ? (
            <p className="text-sm text-muted-foreground">{subtitle}</p>
          ) : (
            <div>
              <CardTitle className="flex items-center gap-2">
                <Icon className="h-5 w-5" />
                {title}
              </CardTitle>
              <p className="text-sm text-muted-foreground mt-1">{subtitle}</p>
            </div>
          )}
          <div className="flex items-center gap-2" data-tour={!embedded ? "master-data.code-name.header-actions" : undefined}>
            <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
              <RefreshCw className={`h-4 w-4 mr-2 ${isFetching ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            <PermissionActionGuard menuCode={menuCode} action="canCreate">
              <Button size="sm" onClick={openAdd}>
                <Plus className="h-4 w-4 mr-2" />
                Add {entityLabel}
              </Button>
            </PermissionActionGuard>
          </div>
        </CardHeader>

        <CardContent className={embedded ? "px-0 pb-0" : undefined}>
          {error ? (
            <div className="text-center py-8 text-destructive">
              <p>
                Failed to load {lowerPlural}: {error.message}
              </p>
              <Button variant="outline" className="mt-4" onClick={() => refetch()}>
                Try Again
              </Button>
            </div>
          ) : (
            <>
              {/* Search */}
              <div className="flex items-end gap-3 mb-4" data-tour={!embedded ? "master-data.code-name.search" : undefined}>
                <div className="flex-1 max-w-[320px]">
                  <label className="text-xs font-medium text-muted-foreground mb-1 block">Search</label>
                  <div className="relative">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      placeholder="Search code, name or description..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="h-9 pl-9"
                    />
                  </div>
                </div>
                {searchTerm && (
                  <Button variant="ghost" size="sm" onClick={() => setSearchTerm("")} className="h-9">
                    <X className="h-4 w-4 mr-1" />
                    Clear
                  </Button>
                )}
              </div>

              {/* Table */}
              <div className="rounded-md border overflow-x-auto">
                <Table>
                  <TableHeader data-tour={!embedded ? "master-data.code-name.table-header" : undefined}>
                    <TableRow>
                      <TableHead className="w-[60px]">No.</TableHead>
                      <TableHead className="w-[140px]">Code</TableHead>
                      <TableHead className="min-w-[180px]">Name</TableHead>
                      <TableHead className="min-w-[220px]">Description</TableHead>
                      {usage && <TableHead className="w-[150px]">{usage.header}</TableHead>}
                      <TableHead className="w-[170px]">Last Updated</TableHead>
                      <TableHead className="w-[80px] text-center">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {isLoading ? (
                      Array.from({ length: 5 }).map((_, i) => (
                        <TableRow key={i}>
                          <TableCell><Skeleton className="h-4 w-6" /></TableCell>
                          <TableCell><Skeleton className="h-4 w-20" /></TableCell>
                          <TableCell><Skeleton className="h-4 w-40" /></TableCell>
                          <TableCell><Skeleton className="h-4 w-56" /></TableCell>
                          {usage && <TableCell><Skeleton className="h-4 w-20" /></TableCell>}
                          <TableCell><Skeleton className="h-4 w-28" /></TableCell>
                          <TableCell><Skeleton className="h-8 w-8 rounded mx-auto" /></TableCell>
                        </TableRow>
                      ))
                    ) : pageItems.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={columnCount} className="normal-case text-center py-10 text-muted-foreground">
                          {searchTerm ? `No matching ${lowerPlural} found` : `No ${lowerPlural} yet`}
                        </TableCell>
                      </TableRow>
                    ) : (
                      pageItems.map((item, index) => (
                        <TableRow key={item.id} className="cursor-pointer" onClick={() => openView(item)}>
                          <TableCell className="text-muted-foreground">
                            {(page - 1) * PER_PAGE + index + 1}
                          </TableCell>
                          <TableCell>
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-primary/10 text-primary">
                              {item.code}
                            </span>
                          </TableCell>
                          <TableCell className="font-medium normal-case">{item.name || "-"}</TableCell>
                          <TableCell className="text-sm normal-case text-muted-foreground max-w-[360px]">
                            <span className="line-clamp-2" title={item.description ?? undefined}>
                              {item.description || "-"}
                            </span>
                          </TableCell>
                          {usage && (
                            <TableCell className="text-sm normal-case" onClick={(e) => usage.onOpen && e.stopPropagation()}>
                              {usage.isLoading ? (
                                <Skeleton className="h-4 w-16" />
                              ) : usage.count(item) === 0 ? (
                                <span className="text-muted-foreground">Not used</span>
                              ) : usage.onOpen ? (
                                <button
                                  type="button"
                                  className="text-primary hover:underline"
                                  onClick={() => usage.onOpen?.(item)}
                                >
                                  {usage.label(usage.count(item))}
                                </button>
                              ) : (
                                usage.label(usage.count(item))
                              )}
                            </TableCell>
                          )}
                          <TableCell className="text-sm normal-case">
                            <div>{formatDateTime(item.updateddate || item.createddate)}</div>
                            {(item.updatedby || item.createdby) && (
                              <div className="text-xs text-muted-foreground">
                                {item.updatedby || item.createdby}
                              </div>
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
                                <DropdownMenuItem onClick={() => openView(item)}>
                                  <Eye className="h-4 w-4 mr-2" />
                                  View
                                </DropdownMenuItem>
                                {perm.canEdit && (
                                  <DropdownMenuItem onClick={() => openEdit(item)}>
                                    <Pencil className="h-4 w-4 mr-2" />
                                    Edit
                                  </DropdownMenuItem>
                                )}
                                {perm.canDelete && (
                                  <DropdownMenuItem
                                    onClick={() => openDelete(item)}
                                    className="text-destructive focus:text-destructive"
                                  >
                                    <Trash2 className="h-4 w-4 mr-2" />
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
              {!isLoading && items.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 mt-4 px-1">
                  <div className="text-sm text-muted-foreground">
                    Showing {(page - 1) * PER_PAGE + 1} to {Math.min(page * PER_PAGE, items.length)} of{" "}
                    {items.length} record{items.length === 1 ? "" : "s"}
                    {searchTerm && ` (filtered from ${allItems.length})`}
                  </div>
                  {totalPages > 1 && (
                    <div className="flex items-center gap-2">
                      <Button variant="outline" size="sm" onClick={() => setPage((p) => p - 1)} disabled={page <= 1}>
                        <ChevronLeft className="h-4 w-4" />
                        Previous
                      </Button>
                      <span className="text-sm px-2">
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

      {/* ─── Add / Edit / View Dialog ─── */}
      <Dialog
        open={dialogMode === "add" || dialogMode === "edit" || dialogMode === "view"}
        onOpenChange={(open) => !open && !upsertMutation.isPending && closeDialog()}
      >
        <DialogContent className="sm:max-w-[480px]">
          {(dialogMode === "add" || dialogMode === "edit" || dialogMode === "view") && (
            <CodeNameMasterFormDialog
              mode={dialogMode}
              entityLabel={entityLabel}
              icon={Icon}
              codePlaceholder={codePlaceholder}
              namePlaceholder={namePlaceholder}
              item={dialogMode === "add" ? null : detailItem}
              isLoading={dialogMode !== "add" && isLoadingDetail && !detailItem}
              isSaving={upsertMutation.isPending}
              existingCodes={otherCodes}
              onClose={closeDialog}
              onSubmit={handleSave}
            />
          )}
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
              Delete {entityLabel}
            </DialogTitle>
          </DialogHeader>
          {usage && usedCount > 0 ? (
            <p className="text-sm text-muted-foreground py-2">
              <span className="font-semibold text-foreground">
                {selected?.code} — {selected?.name}
              </span>{" "}
              cannot be deleted: {usage.blockedReason(usedCount)}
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
            <Button variant="outline" onClick={closeDialog} disabled={deleteMutation.isPending}>
              {usage && usedCount > 0 ? "Close" : "Cancel"}
            </Button>
            <Button
              color="destructive"
              onClick={handleDelete}
              disabled={deleteMutation.isPending || (!!usage && (usedCount > 0 || !!usage.isLoading))}
            >
              {deleteMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CodeNameMasterPage;
