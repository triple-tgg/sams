import type { ThfMappingStatus } from "@/lib/api/flight/filghtlist.interface";

/** The names users see for each THF status, so a filter and a summary never name the same status differently. */
export const THF_STATUS_LABELS: Record<ThfMappingStatus, string> = {
    NONE: "None",
    REVISION_REQUESTED: "Revision Requested",
    REVISED: "Revised",
    MAPPED: "Mapped",
    LOCKED: "Locked",
};

/** The fields of a THF row (from any list / detail API) that decide its workflow status. */
export interface ThfStatusSource {
    state?: string | null;
    mappingStatus?: string | null;
    isMapping?: boolean | null;
}

/** Workflow status of a THF, taken from the API only; decides which actions are allowed. */
export function getThfStatus(thf: ThfStatusSource) {
    // Either field can say the THF is locked; some responses carry no mapping status
    const mappingStatus: ThfMappingStatus =
        thf.state === "locked"
            ? "LOCKED"
            : (thf.mappingStatus?.toUpperCase() as ThfMappingStatus | undefined) || (thf.isMapping ? "MAPPED" : "NONE");
    const isLocked = mappingStatus === "LOCKED";
    const isPendingUnlock = !isLocked && thf.state === "pending_unlock";
    const isRevisionRequired =
        !isLocked && !isPendingUnlock && (thf.state === "revision_required" || mappingStatus === "REVISION_REQUESTED");

    return { mappingStatus, isLocked, isPendingUnlock, isRevisionRequired };
}

/** The revision workflow fields of a THF, used to show Accounting's request. */
export interface ThfRevisionSource extends ThfStatusSource {
    revisionReason?: string | null;
    revisionCategory?: string | null;
    revisionRequestedBy?: string | null;
    revisionRequestedAt?: string | null;
}

/**
 * Accounting's open revision request, or null. The line maintenance of the flight detail API
 * is loaded with the form, so it decides whenever it carries a mapping status; the fallback
 * (e.g. the Flight List row, which may be older) is used until then.
 */
export function getThfRevisionRequest(
    lineMaintenance: ThfRevisionSource | null | undefined,
    fallback: ThfRevisionSource | null | undefined,
) {
    const source = lineMaintenance?.mappingStatus ? lineMaintenance : fallback;
    if (!source || !getThfStatus(source).isRevisionRequired) return null;

    return {
        reason: source.revisionReason,
        category: source.revisionCategory,
        requestedBy: source.revisionRequestedBy,
        requestedAt: source.revisionRequestedAt,
    };
}

export type ThfRevisionRequest = NonNullable<ReturnType<typeof getThfRevisionRequest>>;

export interface RememberedThfRevisionRequest {
    flightInfosId: number;
    request: ThfRevisionRequest;
}

/**
 * Keeps Accounting's request while the THF form stays open on the same flight, because saving the
 * attachments can end it on the server before the technician has finished correcting the THF.
 * Only a request seen with the flight detail loaded is kept; before that it may come from an older list row.
 * Returns `previous` itself when nothing changes.
 */
export function rememberThfRevisionRequest(
    previous: RememberedThfRevisionRequest | null,
    current: { isOpen: boolean; flightInfosId: number | null; isDetailLoaded: boolean; request: ThfRevisionRequest | null },
): RememberedThfRevisionRequest | null {
    const { isOpen, flightInfosId, isDetailLoaded, request } = current;
    if (!isOpen || flightInfosId === null) return null;

    const kept = previous?.flightInfosId === flightInfosId ? previous : null;
    if (!isDetailLoaded || !request) return kept;

    const isUnchanged =
        kept !== null &&
        kept.request.reason === request.reason &&
        kept.request.category === request.category &&
        kept.request.requestedBy === request.requestedBy &&
        kept.request.requestedAt === request.requestedAt;
    return isUnchanged ? kept : { flightInfosId, request };
}

/** Only a MAPPED THF with no open unlock or revision request can be locked. */
export function canLockThf(thf: ThfStatusSource) {
    const { mappingStatus, isPendingUnlock, isRevisionRequired } = getThfStatus(thf);
    return mappingStatus === "MAPPED" && !isPendingUnlock && !isRevisionRequired;
}

export type ThfIndicator = "locked" | "pending_unlock" | "revision_required" | "done" | "draft";

/** The one status a compact THF indicator (e.g. a table icon) shows. */
export function getThfIndicator(thf: ThfStatusSource): ThfIndicator {
    const { isLocked, isPendingUnlock, isRevisionRequired } = getThfStatus(thf);
    if (isLocked) return "locked";
    if (isPendingUnlock) return "pending_unlock";
    if (isRevisionRequired) return "revision_required";
    return thf.state === "save" || thf.state === "submitted" ? "done" : "draft";
}
