"use client";

import React from "react";
import { Lock } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { lockMappedThf, type ThfToLock } from "@/lib/api/lineMaintenances/lockThf";
import { useThfWorkflowMutation } from "@/lib/api/hooks/useThfWorkflowMutation";
import type { FlightItem } from "@/lib/api/flight/filghtlist.interface";

/** What the dialog shows; a Flight List row or the same fields from a Pre-Invoice row. */
export type LockThfTarget = Pick<FlightItem, "lineMaintenancesId" | "thfNumber" | "arrivalFlightNo" | "departureFlightNo"> & {
    airlineObj?: { code?: string | null } | null;
    stationObj?: { code?: string | null } | null;
};

interface LockThfModalProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    flight: LockThfTarget | null;
    onSuccess?: () => void;
}

export function LockThfModal({ open, onOpenChange, flight, onSuccess }: LockThfModalProps) {
    const lockMutation = useThfWorkflowMutation({
        // Re-reads the status first: the row on screen may be out of date
        mutationFn: (thf: ThfToLock) => lockMappedThf(thf),
        errorMessage: "Failed to lock THF.",
        onSuccess: () => {
            toast.success(`THF ${flight?.thfNumber || ""} locked.`);
            onSuccess?.();
            onOpenChange(false);
        },
    });

    if (!flight) return null;

    return (
        <Dialog open={open} onOpenChange={(next) => !lockMutation.isPending && onOpenChange(next)}>
            <DialogContent className="sm:max-w-[460px]">
                <DialogHeader>
                    <div className="flex items-center gap-2 text-slate-700">
                        <Lock className="h-5 w-5" />
                        <DialogTitle className="text-lg">Lock THF</DialogTitle>
                    </div>
                    <DialogDescription className="text-xs text-muted-foreground pt-1">
                        Locking marks this THF as completed. It can no longer be re-mapped or sent back for revision.
                    </DialogDescription>
                </DialogHeader>

                <div className="my-3 p-3 bg-slate-50 border rounded-lg text-xs grid grid-cols-2 gap-2 text-slate-700">
                    <div className="col-span-2">
                        <span className="text-muted-foreground">THF Number: </span>
                        <span className="font-semibold text-slate-900">{flight.thfNumber || "-"}</span>
                    </div>
                    <div className="col-span-2">
                        <span className="text-muted-foreground">Flight No: </span>
                        <span className="font-semibold text-slate-900">{flight.arrivalFlightNo || flight.departureFlightNo || "-"}</span>
                    </div>
                    <div>
                        <span className="text-muted-foreground">Airline: </span>
                        <span className="font-semibold text-slate-900">{flight.airlineObj?.code || "-"}</span>
                    </div>
                    <div>
                        <span className="text-muted-foreground">Station: </span>
                        <span className="font-semibold text-slate-900">{flight.stationObj?.code || "-"}</span>
                    </div>
                </div>

                <DialogFooter className="gap-2 sm:gap-1">
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => onOpenChange(false)}
                        disabled={lockMutation.isPending}
                    >
                        Cancel
                    </Button>
                    <Button
                        type="button"
                        size="sm"
                        disabled={lockMutation.isPending || !flight.lineMaintenancesId}
                        onClick={() =>
                            flight.lineMaintenancesId &&
                            lockMutation.mutate({ lineMaintenancesId: flight.lineMaintenancesId, thfNumber: flight.thfNumber })
                        }
                    >
                        <Lock className="h-3.5 w-3.5 mr-1.5" />
                        {lockMutation.isPending ? "Locking..." : "Confirm Lock"}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
