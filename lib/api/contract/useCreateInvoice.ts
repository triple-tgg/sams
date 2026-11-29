"use client";
import { useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { getApiErrorMessage } from "@/lib/api/apiErrorMessage";
import { useMapContractsV2 } from "./mappingContractsV2.hooks";
import {
    describeAutoSelections,
    findThfsNeedingServices,
    getServiceTypeRoles,
    planRoleSelection,
    preCheckMappingContracts,
    saveSelectedRoles,
    withoutSkipped,
    type RoleSelection,
    type RoleSelectionPlan,
    type RoleSelectionTarget,
} from "./serviceTypeRole";
import { readThfServices, type ThfServices } from "./thfServiceRates";

/** THF details read at the same time. */
const SERVICE_READ_BATCH = 5;

async function readServices(targets: RoleSelectionTarget[]) {
    const servicesById = new Map<number, ThfServices>();
    for (let start = 0; start < targets.length; start += SERVICE_READ_BATCH) {
        await Promise.all(
            targets.slice(start, start + SERVICE_READ_BATCH).map(async (target) => {
                servicesById.set(target.lineMaintenanceId, await readThfServices(target));
            }),
        );
    }
    return servicesById;
}

const showError = (error: unknown, fallback: string) =>
    toast.error(getApiErrorMessage(error) ?? fallback, { duration: Infinity, closeButton: true });

/**
 * Create Invoice: pre-check → (choose or auto-select Engineer / Mechanic → re-check status → save on the THF)
 * → map contracts.
 * Contracts are only mapped when every earlier step succeeded.
 */
export function useCreateInvoice({ onCreated }: { onCreated: () => void }) {
    const qc = useQueryClient();
    const mapping = useMapContractsV2();
    /** The request waiting in the selection dialog; null while it is closed. */
    const [pending, setPending] = useState<RoleSelectionPlan | null>(null);
    // State updates are too late to stop a double click
    const busy = useRef(false);

    const preCheck = useMutation({
        mutationFn: async (targets: RoleSelectionTarget[]) => {
            const items = await preCheckMappingContracts(targets.map((t) => t.lineMaintenanceId));
            // The role master is only needed when some THF has Standby / On-Call
            const roles = items.some((item) => item.requiresRoleSelection)
                ? await qc.fetchQuery({
                      queryKey: ["serviceTypeRoles"],
                      queryFn: getServiceTypeRoles,
                      staleTime: 5 * 60 * 1000,
                  })
                : [];
            const services = await readServices(findThfsNeedingServices(targets, items, roles));
            return planRoleSelection(targets, items, roles, services);
        },
        onError: (error) => showError(error, "Failed to check THF before creating the invoice."),
    });

    const saveRoles = useMutation({
        mutationFn: async ({ plan, selection }: { plan: RoleSelectionPlan; selection: RoleSelection }) =>
            saveSelectedRoles(plan, selection),
        onSuccess: (_data, { plan }) => {
            if (!plan.autoSelections.length) return;
            // Stays until closed: the success message covers it at first, and it reports a change to the THF
            toast.info("Role selected automatically (the only one with a rate).", {
                description: describeAutoSelections(plan.autoSelections),
                duration: Infinity,
                closeButton: true,
            });
        },
        onError: (error) => showError(error, "Failed to save the role."),
        // Some roles may have been saved even when a later one failed
        onSettled: () => qc.invalidateQueries({ queryKey: ["thfDocumentList"] }),
    });

    const mapContracts = async (targets: RoleSelectionTarget[]) => {
        try {
            await mapping.mutateAsync({ lineMaintenanceIdLiist: targets.map((t) => t.lineMaintenanceId) });
            onCreated();
        } catch {
            // Error toast is handled in useMapContractsV2 onError
        }
    };

    const start = async (targets: RoleSelectionTarget[]) => {
        if (!targets.length || busy.current || mapping.isProcessing || pending) return;
        busy.current = true;
        try {
            const plan = await preCheck.mutateAsync(targets);
            if (plan.rows.length) {
                setPending(plan);
                return;
            }
            if (plan.autoSelections.length) {
                await saveRoles.mutateAsync({ plan, selection: {} });
            }
            await mapContracts(plan.targets);
        } catch {
            // Error toasts are handled in the onError of preCheck and saveRoles
        } finally {
            busy.current = false;
        }
    };

    /** `skipped`: THFs the user left out; they keep their role and get no invoice now. */
    const confirmSelection = async (selection: RoleSelection, skipped: number[] = []) => {
        if (!pending || busy.current) return;
        const plan = withoutSkipped(pending, skipped);
        if (!plan.targets.length) return;
        busy.current = true;
        try {
            // A failed save keeps the dialog open so the user can retry
            await saveRoles.mutateAsync({ plan, selection });
            setPending(null);
            if (skipped.length) {
                const labels = pending.targets
                    .filter((t) => skipped.includes(t.lineMaintenanceId))
                    .map((t) => t.thfNumber || `THF #${t.lineMaintenanceId}`);
                toast.info(`${skipped.length} THF not invoiced`, {
                    description: `${labels.join(", ")}. Select them again when they are ready.`,
                    duration: 15_000,
                    closeButton: true,
                });
            }
            await mapContracts(plan.targets);
        } catch {
            // Error toast is handled in saveRoles onError
        } finally {
            busy.current = false;
        }
    };

    return {
        start,
        confirmSelection,
        cancelSelection: () => {
            if (!saveRoles.isPending) setPending(null);
        },
        pendingSelection: pending,
        isChecking: preCheck.isPending,
        isSaving: saveRoles.isPending,
        isMapping: mapping.isProcessing,
        isAwaitingServer: mapping.isAwaitingServer,
        /** True from the first request until the invoice request (and any re-check) has finished. */
        isProcessing: preCheck.isPending || saveRoles.isPending || mapping.isProcessing,
    };
}
