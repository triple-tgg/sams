"use client";

import { useState } from "react";
import { Loader2, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { useMenuPermission } from "@/hooks/use-menu-permission";
import { MENU_REF } from "@/lib/permission-codes";
import { useRunAutoRoster } from "@/lib/api/hr/time-leave.hooks";
import ReAutoRosterDialog from "./ReAutoRosterDialog";

/**
 * Re-auto Roster for an HR page's ⋮ menu (Shift Schedule, Leave).
 * The auto roster creates and replaces shifts, so it follows the Shift Schedule permission
 * (Create and Edit) whatever page it is on. Render `menuItem` inside the DropdownMenuContent
 * and `dialog` outside the menu (the menu unmounts its content when it closes).
 */
export function useReAutoRoster(dataTour: string) {
  const perm = useMenuPermission(MENU_REF.HR_SHIFT_SCHEDULE);
  const canRun = perm.canCreate && perm.canEdit;
  const run = useRunAutoRoster();
  const [open, setOpen] = useState(false);

  const handleRun = () => {
    if (!canRun) return;
    run.mutate(undefined, {
      onSuccess: (res) => {
        if (res?.error) {
          toast.error(res.error);
          return;
        }
        const msg = res?.message && res.message.toLowerCase() !== "success" ? res.message : "";
        toast.success(msg ? `Auto roster finished: ${msg}` : "Auto roster finished");
        setOpen(false);
      },
      onError: (err) => toast.error(err.message || "Failed to run the auto roster"),
    });
  };

  const menuItem = canRun ? (
    <DropdownMenuItem onSelect={() => setOpen(true)} disabled={run.isPending} data-tour={dataTour}>
      {run.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Wand2 className="mr-2 h-4 w-4" />}
      Re-auto Roster
    </DropdownMenuItem>
  ) : null;

  const dialog = (
    <ReAutoRosterDialog open={open} isRunning={run.isPending} onCancel={() => setOpen(false)} onConfirm={handleRun} />
  );

  return { canRun, menuItem, dialog };
}
