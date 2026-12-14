import { getThfStatus } from "@/lib/utils/thfStatus";
import { getListDoneOrMapped, mapDoneOrMappedToFlightItem, type ListDoneOrMappedRequest } from "./listDoneOrMapped";

const PAGE_SIZE = 50;

export interface LockedThfCheck {
    /** Labels of the locked THFs on the first page that has any; [] when none of the results is locked. */
    locked: string[];
    /** How many THFs match the search on the server now. */
    total: number;
}

/**
 * Reads every page of a THF DOCUMENT search until it finds a locked THF. The table holds one page only,
 * so it can't tell. Throws when the whole result could not be read.
 */
export const findLockedThfs = async (
    request: ListDoneOrMappedRequest,
    thfStateCodeById: Map<number, string>,
): Promise<LockedThfCheck> => {
    let read = 0;
    for (let page = 1; ; page++) {
        const list = await getListDoneOrMapped({ ...request, page, perPage: PAGE_SIZE });
        if (list.message === "error") throw new Error(list.error || "Failed to check THF status.");

        const rows = list.responseData ?? [];
        const total = list.totalAll ?? 0;
        const locked = rows
            .filter((row) => getThfStatus(mapDoneOrMappedToFlightItem(row, { thfStateCodeById })).isLocked)
            .map((row) => row.lineMaintenancesObj?.thfNumber || `THF #${row.lineMaintenancesObj?.id ?? "-"}`);
        if (locked.length) return { locked, total };

        read += rows.length;
        if (read >= total) return { locked: [], total };
        if (!rows.length) throw new Error("Could not check the status of every THF. Please search again.");
    }
};
