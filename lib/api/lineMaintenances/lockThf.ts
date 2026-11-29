import { canLockThf, getThfStatus } from "@/lib/utils/thfStatus";
import { readLatestThf, type ThfRef } from "./readLatestThf";
import { lockThfApi, type LockThfResponse } from "./thfRevision";

export type ThfToLock = ThfRef;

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
