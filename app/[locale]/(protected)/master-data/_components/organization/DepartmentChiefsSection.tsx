"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Crown, Loader2, Search, UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { isChiefSuccess, type DepartmentChief } from "@/lib/api/master/department-chiefs";
import { useDeleteDepartmentChief, useUpsertDepartmentChief } from "@/lib/api/master/department-chiefs.hooks";
import type { StaffOption } from "@/lib/api/hooks/useStaffListForImport";

type Props = {
  department: { id: number; code: string; name: string };
  chiefs: DepartmentChief[];
  chiefsLoading: boolean;
  /** Active staff by id, for names and the picker */
  staffById: Map<number, StaffOption>;
  staffLoading: boolean;
  canAdd: boolean;
  canRemove: boolean;
};

const MAX_RESULTS = 50;

export const chiefLabel = (staffId: number, staffById: Map<number, StaffOption>) =>
  staffById.get(staffId)?.name ?? `Staff #${staffId}`;

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("") || "?";

/** The chiefs of one Company department, with add and remove */
export default function DepartmentChiefsSection({
  department,
  chiefs,
  chiefsLoading,
  staffById,
  staffLoading,
  canAdd,
  canRemove,
}: Props) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [removing, setRemoving] = useState<DepartmentChief | null>(null);
  const upsert = useUpsertDepartmentChief();
  const remove = useDeleteDepartmentChief();

  const chiefIds = useMemo(() => new Set(chiefs.map((c) => c.staffId)), [chiefs]);

  const results = useMemo(() => {
    const q = search.trim().toLowerCase();
    const all = [...staffById.values()].filter((s) => !chiefIds.has(s.id));
    const matched = q
      ? all.filter((s) =>
          [s.code, s.name, s.jobTitle, s.departmentName].some((v) => v?.toLowerCase().includes(q))
        )
      : all;
    return { total: matched.length, list: matched.slice(0, MAX_RESULTS) };
  }, [staffById, chiefIds, search]);

  const openPicker = () => {
    setSearch("");
    setPickerOpen(true);
  };

  const addChief = (staff: StaffOption) => {
    if (!canAdd || chiefIds.has(staff.id)) return;
    upsert.mutate(
      { id: 0, staffId: staff.id, staffDepartmentId: department.id },
      {
        onSuccess: (res) => {
          if (!isChiefSuccess(res)) {
            toast.error(res?.error || "Failed to add department chief");
            return;
          }
          toast.success(`${staff.name} added as chief of ${department.name}`);
          setPickerOpen(false);
        },
        onError: (err) => toast.error(err.message || "Failed to add department chief"),
      }
    );
  };

  const confirmRemove = () => {
    if (!removing || !canRemove) return;
    remove.mutate(removing.id, {
      onSuccess: (res) => {
        if (!isChiefSuccess(res)) {
          toast.error(res?.error || "Failed to remove department chief");
          return;
        }
        toast.success("Department chief removed");
        setRemoving(null);
      },
      onError: (err) => toast.error(err.message || "Failed to remove department chief"),
    });
  };

  return (
    <div className="border-t pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div>
          <h4 className="text-sm font-semibold">
            Department Chiefs {chiefsLoading ? "" : `(${chiefs.length})`}
          </h4>
          <p className="text-xs text-muted-foreground">Staff who head this department.</p>
        </div>
        {canAdd && (
          <Button variant="outline" size="sm" onClick={openPicker}>
            <UserPlus className="h-4 w-4 mr-2" />
            Add Chief
          </Button>
        )}
      </div>

      {chiefsLoading ? (
        <Skeleton className="h-14 w-full" />
      ) : chiefs.length === 0 ? (
        <div className="rounded-md border border-dashed px-4 py-5 text-center text-sm text-muted-foreground">
          No chief assigned yet
        </div>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2">
          {chiefs.map((c) => {
            const staff = staffById.get(c.staffId);
            const label = chiefLabel(c.staffId, staffById);
            return (
              <div key={c.id} className="flex items-center gap-3 rounded-md border px-3 py-2">
                <div className="h-9 w-9 shrink-0 rounded-full bg-primary/10 text-primary flex items-center justify-center text-xs font-semibold">
                  {initials(label)}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium truncate">{label}</p>
                  <p className="text-xs text-muted-foreground truncate">
                    {staff
                      ? [staff.code, staff.jobTitle].filter(Boolean).join(" · ") || "-"
                      : staffLoading
                        ? "Loading…"
                        : "Not found in active staff"}
                  </p>
                </div>
                {canRemove && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-muted-foreground hover:text-destructive"
                    onClick={() => setRemoving(c)}
                    aria-label={`Remove ${label}`}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ─── Staff picker ─── */}
      <Dialog open={pickerOpen} onOpenChange={(open) => !open && !upsert.isPending && setPickerOpen(false)}>
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Crown className="h-5 w-5 text-primary" />
              Add Department Chief
            </DialogTitle>
            <DialogDescription>
              Choose a staff member to head {department.code} · {department.name}.
            </DialogDescription>
          </DialogHeader>
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              autoFocus
              placeholder="Search employee ID, name, position..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-9 pl-9"
            />
          </div>
          <div className="max-h-[360px] overflow-y-auto rounded-md border">
            {staffLoading ? (
              <div className="p-2 space-y-1">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-11 w-full" />
                ))}
              </div>
            ) : results.list.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">No matching staff</p>
            ) : (
              results.list.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  disabled={upsert.isPending}
                  onClick={() => addChief(s)}
                  className={cn(
                    "w-full flex items-center gap-3 px-3 py-2 text-left border-b last:border-b-0 transition-colors",
                    "hover:bg-muted disabled:opacity-60"
                  )}
                >
                  <div className="h-8 w-8 shrink-0 rounded-full bg-muted flex items-center justify-center text-xs font-semibold">
                    {initials(s.name)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium truncate">{s.name}</p>
                    <p className="text-xs text-muted-foreground truncate">
                      {[s.code, s.jobTitle, s.departmentName].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  {upsert.isPending && upsert.variables?.staffId === s.id && (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  )}
                </button>
              ))
            )}
          </div>
          {!staffLoading && results.total > results.list.length && (
            <p className="text-xs text-muted-foreground">
              Showing {results.list.length} of {results.total}. Type to narrow the list.
            </p>
          )}
        </DialogContent>
      </Dialog>

      {/* ─── Remove confirmation ─── */}
      <Dialog open={removing !== null} onOpenChange={(open) => !open && !remove.isPending && setRemoving(null)}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-5 w-5" />
              Remove Department Chief
            </DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground py-2">
            Remove{" "}
            <span className="font-semibold text-foreground">
              {removing ? chiefLabel(removing.staffId, staffById) : ""}
            </span>{" "}
            as chief of <span className="font-semibold text-foreground">{department.name}</span>? The staff record
            itself is not changed.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRemoving(null)} disabled={remove.isPending}>
              Cancel
            </Button>
            <Button color="destructive" onClick={confirmRemove} disabled={remove.isPending}>
              {remove.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Remove
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
