import { canLockThf, getThfStatus } from "@/lib/utils/thfStatus";
import { buildListDoneOrMappedRequest, getListDoneOrMapped, mapDoneOrMappedToFlightItem } from "./listDoneOrMapped";
import { getThfStatesApi, lockThfApi, type LockThfResponse } from "./thfRevision";

export interface ThfToLock {
    lineMaintenancesId: number;
    thfNumber?: string | null;
}

/** The THF as the server has it now, searched over all dates. */
const readLatestThf = async ({ lineMaintenancesId, thfNumber }: ThfToLock) => {
    const request = buildListDoneOrMappedRequest(
        { dateStart: "2000-01-01", dateEnd: "2099-12-31", thfNumber: thfNumber ?? "" },
        1,
        100,
    );
    const [list, states] = await Promise.all([getListDoneOrMapped(request), getThfStatesApi()]);
    if (list.message === "error") {
        throw new Error(list.error || "Failed to check the latest THF status.");
    }
    const item = list.responseData?.find((row) => row.lineMaintenancesObj?.id === lineMaintenancesId);
    const thfStateCodeById = new Map(states.map((state) => [state.id, state.code] as const));
    return item ? mapDoneOrMappedToFlightItem(item, { thfStateCodeById }) : null;
};

const lockBlocker = (thf: Parameters<typeof getThfStatus>[0]): string => {
    const { mappingStatus, isLocked, isPendingUnlock, isRevisionRequired } = getThfStatus(thf);
    if (isLocked) return "This THF is already locked.";
    if (isPendingUnlock) return "This THF has an unlock request waiting for review, so it can't be locked.";
    if (isRevisionRequired) return "A revision was requested for this THF, so it can't be locked.";
    return `Only a MAPPED THF can be locked. Current status: ${mappingStatus}.`;
};

/**
 * Lock a THF only if the server still has it as MAPPED. The server does not check the status
 * itself, and the list on screen may be out of date.
 */
export const lockMappedThf = async (thf: ThfToLock): Promise<LockThfResponse> => {
    const latest = await readLatestThf(thf);
    if (!latest) {
        throw new Error("Could not confirm the latest status of this THF. Refresh the list and try again.");
    }
    if (!canLockThf(latest)) {
        throw new Error(lockBlocker(latest));
    }
    return lockThfApi(thf.lineMaintenancesId);
};
