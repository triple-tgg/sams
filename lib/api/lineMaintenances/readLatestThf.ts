import { buildListDoneOrMappedRequest, getListDoneOrMapped, mapDoneOrMappedToFlightItem } from "./listDoneOrMapped";
import { getThfStatesApi } from "./thfRevision";

export interface ThfRef {
    lineMaintenancesId: number;
    thfNumber?: string | null;
}

/**
 * The THF as the server has it now, searched over all dates; null when it is not in the list.
 * Used before actions the server does not guard by status, because the list on screen may be out of date.
 * Pass `states` to share one read of the state master between several THFs.
 */
export const readLatestThf = async ({ lineMaintenancesId, thfNumber }: ThfRef, states = getThfStatesApi()) => {
    const request = buildListDoneOrMappedRequest(
        { dateStart: "2000-01-01", dateEnd: "2099-12-31", thfNumber: thfNumber ?? "" },
        1,
        100,
    );
    const [list, thfStates] = await Promise.all([getListDoneOrMapped(request), states]);
    if (list.message === "error") {
        throw new Error(list.error || "Failed to check the latest THF status.");
    }
    const item = list.responseData?.find((row) => row.lineMaintenancesObj?.id === lineMaintenancesId);
    const thfStateCodeById = new Map(thfStates.map((state) => [state.id, state.code] as const));
    return item ? mapDoneOrMappedToFlightItem(item, { thfStateCodeById }) : null;
};
