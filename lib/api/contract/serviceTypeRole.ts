import axiosConfig from "@/lib/axios.config";
import { getApiErrorMessage } from "@/lib/api/apiErrorMessage";
import { readLatestThf } from "@/lib/api/lineMaintenances/readLatestThf";
import { getThfStatesApi } from "@/lib/api/lineMaintenances/thfRevision";
import { getThfStatus } from "@/lib/utils/thfStatus";
import { getMissingServices, type ThfServices } from "./thfServiceRates";

/** Engineer / Mechanic master (GET /master/serviceTypeRoles/listdata). */
export interface ServiceTypeRole {
    id: number;
    code: string | null;
    name: string | null;
    sortOrder: number | null;
    isdelete: boolean | null;
}

/** One THF as returned by POST /lineMaintenances/mapping-contracts-v2/pre-check. */
export interface PreCheckItem {
    lineMaintenanceId: number;
    thfNumber: string | null;
    serviceTypeRoleId: number | null;
    serviceTypeRoleObj: ServiceTypeRole | null;
    /** The THF has Standby / On-Call, so its price depends on Engineer or Mechanic. */
    requiresRoleSelection: boolean;
    /** The role the API will price with: the saved one, or the only one that has a rate. */
    effectiveServiceTypeRoleId: number | null;
    /** The matched contract, and its rates. */
    contractId: number | null;
    contractPricingId: number | null;
    standbyEngineerRate: number | null;
    standbyMechanicRate: number | null;
    onCallEngineerRate: number | null;
    onCallMechanicRate: number | null;
    messages?: string | null;
}

/** A THF the user asked to invoice; the extra fields are only shown in the selection dialog. */
export interface RoleSelectionTarget {
    lineMaintenanceId: number;
    thfNumber: string | null;
    /** An invoice already exists, so the saved role is confirmed again before recalculating. */
    isRemap: boolean;
    /** Used to read the services of the THF. */
    flightInfosId?: number | null;
    airlineCode?: string | null;
    stationCode?: string | null;
    flightNo?: string | null;
}

export interface RoleOption {
    id: number;
    name: string;
    standbyRate: number | null;
    onCallRate: number | null;
    /** False when the contract has no rate for any service of the THF, so the role would price 0. */
    isAvailable: boolean;
}

/** A THF the user has to choose a role for. */
export interface RoleSelectionRow extends RoleSelectionTarget {
    savedRoleId: number | null;
    /** Preselected in the dialog; null when the user has to choose. */
    defaultRoleId: number | null;
    /** The matched contract; null when there is none. */
    contractId: number | null;
    options: RoleOption[];
    /** Read only when some role lacks a rate; used to warn about a service priced as 0. */
    services: ThfServices | null;
}

export interface RoleChange {
    lineMaintenanceId: number;
    thfNumber: string | null;
    serviceTypeRoleId: number;
}

/** A role to save without asking, because it is the only one the contract has rates for. */
export interface AutoRoleSelection extends RoleChange {
    roleName: string;
}

/** A THF that needs no choice, and why; shown in the dialog so the user sees the whole request. */
export interface ReadyThf {
    lineMaintenanceId: number;
    thfNumber: string | null;
    reason: "notRequired" | "auto" | "saved";
    /** The role the invoice will use; null when the THF has no Standby / On-Call. */
    roleName: string | null;
}

export interface RoleSelectionPlan {
    /** Every THF to invoice, including those that need no choice. */
    targets: RoleSelectionTarget[];
    rows: RoleSelectionRow[];
    autoSelections: AutoRoleSelection[];
    ready: ReadyThf[];
}

/** Selected role id per lineMaintenanceId. */
export type RoleSelection = Record<number, number | undefined>;

const thfLabel = (thf: { lineMaintenanceId: number; thfNumber: string | null }) =>
    thf.thfNumber || `THF #${thf.lineMaintenanceId}`;

export const getServiceTypeRoles = async (): Promise<ServiceTypeRole[]> => {
    const res = await axiosConfig.get("/master/serviceTypeRoles/listdata");
    if (res.data?.message === "error") {
        throw new Error(res.data.error || "Failed to load Engineer / Mechanic roles.");
    }
    const roles: ServiceTypeRole[] = res.data?.responseData ?? [];
    return roles.filter((role) => !role.isdelete).sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
};

/** Read-only: reports the role saved on each THF before contracts are mapped. */
export const preCheckMappingContracts = async (lineMaintenanceIds: number[]): Promise<PreCheckItem[]> => {
    const res = await axiosConfig.post("/lineMaintenances/mapping-contracts-v2/pre-check", {
        lineMaintenanceIdLiist: lineMaintenanceIds,
    });
    if (res.data?.message === "error" || !Array.isArray(res.data?.responseData)) {
        throw new Error(res.data?.error || "Failed to check THF before creating the invoice.");
    }
    return res.data.responseData;
};

export const updateServiceTypeRole = async (lineMaintenanceId: number, serviceTypeRoleId: number) => {
    const res = await axiosConfig.post(`/lineMaintenances/${lineMaintenanceId}/update-serviceTypeRole`, {
        serviceTypeRoleId,
    });
    if (res.data?.message === "error") {
        throw new Error(res.data.error || "Failed to save the role.");
    }
    return res.data;
};

const hasRate = (rate: number | null) => (rate ?? 0) > 0;

const toRoleOption = (role: ServiceTypeRole, item: PreCheckItem): RoleOption => {
    const ratesByCode: Record<string, [number | null, number | null]> = {
        ENGINEER: [item.standbyEngineerRate, item.onCallEngineerRate],
        MECHANIC: [item.standbyMechanicRate, item.onCallMechanicRate],
    };
    const [standbyRate, onCallRate] = ratesByCode[role.code?.toUpperCase() ?? ""] ?? [null, null];
    return {
        id: role.id,
        name: role.name || role.code || `Role ${role.id}`,
        standbyRate,
        onCallRate,
        isAvailable: hasRate(standbyRate) || hasRate(onCallRate),
    };
};

const hasBothRates = (option: RoleOption) => hasRate(option.standbyRate) && hasRate(option.onCallRate);

/** THFs whose services must be known, because some role on offer lacks one of the two rates. */
export function findThfsNeedingServices(
    targets: RoleSelectionTarget[],
    items: PreCheckItem[],
    roles: ServiceTypeRole[],
): RoleSelectionTarget[] {
    return targets.filter((target) => {
        const item = items.find((i) => i.lineMaintenanceId === target.lineMaintenanceId);
        if (!item?.requiresRoleSelection) return false;
        return roles.map((role) => toRoleOption(role, item)).some((o) => o.isAvailable && !hasBothRates(o));
    });
}

/**
 * Decides what happens to the role of each THF with Standby / On-Call:
 * - only one role has a rate, and it covers every service the THF has → it is selected automatically;
 * - a usable role is already saved → nothing to ask, unless it lacks a rate for a service of the THF,
 *   or before a re-map with another role to change to;
 * - otherwise the user chooses. A saved role without a rate is never replaced silently.
 * A sole role that lacks a rate for a service of the THF is only preselected, for the user to confirm.
 */
export function planRoleSelection(
    targets: RoleSelectionTarget[],
    items: PreCheckItem[],
    roles: ServiceTypeRole[],
    servicesById: Map<number, ThfServices>,
): RoleSelectionPlan {
    const itemById = new Map(items.map((item) => [item.lineMaintenanceId, item] as const));
    const checkedTargets: RoleSelectionTarget[] = [];
    const autoSelections: AutoRoleSelection[] = [];
    const ready: ReadyThf[] = [];

    const rows = targets.flatMap((target): RoleSelectionRow[] => {
        const item = itemById.get(target.lineMaintenanceId);
        if (!item) {
            throw new Error(`Could not check ${thfLabel(target)}. Refresh the list and try again.`);
        }
        const thf = { ...target, thfNumber: target.thfNumber || item.thfNumber };
        checkedTargets.push(thf);

        const markReady = (reason: ReadyThf["reason"], roleName: string | null = null) => {
            ready.push({ lineMaintenanceId: thf.lineMaintenanceId, thfNumber: thf.thfNumber, reason, roleName });
            return [];
        };
        // Mapping rejects the whole request for one THF without a contract, so it is set aside
        if (item.contractId == null) {
            return [{ ...thf, savedRoleId: item.serviceTypeRoleId ?? null, defaultRoleId: null, contractId: null, options: [], services: null }];
        }
        if (!item.requiresRoleSelection) return markReady("notRequired");
        if (!roles.length) throw new Error("No Engineer / Mechanic roles are available.");

        const contractOptions = roles.map((role) => toRoleOption(role, item));
        const needsServices = contractOptions.some((option) => option.isAvailable && !hasBothRates(option));
        const services = needsServices ? (servicesById.get(thf.lineMaintenanceId) ?? null) : null;
        if (needsServices && !services) {
            throw new Error(`Could not read the services of ${thfLabel(thf)}.`);
        }
        // A role is only usable when it prices a service the THF has; otherwise it would invoice 0
        const options = services
            ? contractOptions.map((option) => ({
                  ...option,
                  isAvailable:
                      (services.standby && hasRate(option.standbyRate)) || (services.onCall && hasRate(option.onCallRate)),
              }))
            : contractOptions;
        const available = options.filter((option) => option.isAvailable);
        const find = (roleId: number | null) => available.find((option) => option.id === roleId);
        const savedRoleId = item.serviceTypeRoleId ?? null;
        const saved = find(savedRoleId);
        const isSavedUnusable = savedRoleId !== null && !saved;
        const sole = available.length === 1 ? available[0] : undefined;

        const coversThf = (option: RoleOption) => !getMissingServices(option, services).length;

        if (sole && coversThf(sole) && !isSavedUnusable) {
            if (savedRoleId === sole.id) return markReady("saved", sole.name);
            autoSelections.push({
                lineMaintenanceId: thf.lineMaintenanceId,
                thfNumber: thf.thfNumber,
                serviceTypeRoleId: sole.id,
                roleName: sole.name,
            });
            return markReady("auto", sole.name);
        }
        const canChange = target.isRemap && available.length > 1;
        if (saved && !canChange && coversThf(saved)) return markReady("saved", saved.name);

        return [{
            ...thf,
            savedRoleId,
            defaultRoleId: (saved ?? find(item.effectiveServiceTypeRoleId) ?? sole)?.id ?? null,
            contractId: item.contractId ?? null,
            options,
            services,
        }];
    });

    return { targets: checkedTargets, rows, autoSelections, ready };
}

const MAX_NAMED_THFS = 5;

/** Which role was selected automatically, for which THFs. */
export function describeAutoSelections(selections: AutoRoleSelection[]): string {
    const byRole = new Map<string, string[]>();
    selections.forEach((s) => byRole.set(s.roleName, [...(byRole.get(s.roleName) ?? []), thfLabel(s)]));
    return Array.from(byRole, ([roleName, labels]) => {
        const hidden = labels.length - MAX_NAMED_THFS;
        const more = hidden > 0 ? ` and ${hidden} more` : "";
        return `${roleName} for ${labels.slice(0, MAX_NAMED_THFS).join(", ")}${more}.`;
    }).join(" ");
}

/** The roles that differ from what is saved. Every THF in the dialog must have a usable selection. */
export function getRoleChanges(rows: RoleSelectionRow[], selection: RoleSelection): RoleChange[] {
    return rows.flatMap((row) => {
        const serviceTypeRoleId = selection[row.lineMaintenanceId];
        const isUsable = row.options.some((option) => option.id === serviceTypeRoleId && option.isAvailable);
        if (serviceTypeRoleId === undefined || !isUsable) {
            throw new Error(`Select Engineer or Mechanic for ${thfLabel(row)}.`);
        }
        return serviceTypeRoleId === row.savedRoleId
            ? []
            : [{ lineMaintenanceId: row.lineMaintenanceId, thfNumber: row.thfNumber, serviceTypeRoleId }];
    });
}

/** Saves one THF at a time and stops at the first failure, so no invoice is created from a partial save. */
export async function saveRoleChanges(changes: RoleChange[]) {
    for (const change of changes) {
        try {
            await updateServiceTypeRole(change.lineMaintenanceId, change.serviceTypeRoleId);
        } catch (error) {
            const reason = getApiErrorMessage(error) ?? "Failed to save the role.";
            throw new Error(`${thfLabel(change)}: ${reason}`);
        }
    }
}

/** THFs checked at the same time, so a full page of selections doesn't flood the API. */
const STATUS_CHECK_BATCH = 5;

/** Why the role of this THF must not change now, or null when it can. */
const roleChangeBlocker = (thf: Awaited<ReturnType<typeof readLatestThf>>, label: string): string | null => {
    if (!thf) return `Could not confirm the latest status of ${label}.`;
    const { isLocked, isPendingUnlock, isRevisionRequired } = getThfStatus(thf);
    if (isLocked) return `${label} is already locked.`;
    if (isPendingUnlock) return `${label} has an unlock request waiting for review.`;
    if (isRevisionRequired) return `A revision was requested for ${label}.`;
    return null;
};

/**
 * Throws unless the server still allows an invoice for every THF. update-serviceTypeRole
 * accepts a locked THF, which would leave its role different from its invoice.
 */
export async function assertThfsCanChangeRole(thfs: RoleSelectionTarget[]) {
    const states = getThfStatesApi();
    const blockers: string[] = [];
    for (let start = 0; start < thfs.length; start += STATUS_CHECK_BATCH) {
        const results = await Promise.all(
            thfs.slice(start, start + STATUS_CHECK_BATCH).map(async (row) => {
                const latest = await readLatestThf(
                    { lineMaintenancesId: row.lineMaintenanceId, thfNumber: row.thfNumber },
                    states,
                );
                return roleChangeBlocker(latest, thfLabel(row));
            }),
        );
        blockers.push(...results.filter((blocker): blocker is string => blocker !== null));
    }
    if (blockers.length) {
        throw new Error(`${blockers.join(" ")} No role was saved. Refresh the list and select the THF again.`);
    }
}

/** The plan without the THFs the user chose not to invoice now. */
export function withoutSkipped(plan: RoleSelectionPlan, skipped: number[]): RoleSelectionPlan {
    const keep = <T extends { lineMaintenanceId: number }>(list: T[]) =>
        list.filter((thf) => !skipped.includes(thf.lineMaintenanceId));
    return {
        targets: keep(plan.targets),
        rows: keep(plan.rows),
        autoSelections: keep(plan.autoSelections),
        ready: keep(plan.ready),
    };
}

/**
 * Saves the automatic and the chosen roles. Every THF of the request is re-checked first
 * (also those whose role doesn't change), since the invoice needs all of them.
 */
export async function saveSelectedRoles({ targets, rows, autoSelections }: RoleSelectionPlan, selection: RoleSelection) {
    const changes = [...autoSelections, ...getRoleChanges(rows, selection)];
    await assertThfsCanChangeRole(targets);
    await saveRoleChanges(changes);
}
