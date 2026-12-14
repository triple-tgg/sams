import { describe, expect, it } from "vitest";
import { buildListDoneOrMappedRequest, mapDoneOrMappedToFlightItem, type DoneOrMappedItem } from "./listDoneOrMapped";

const item = (unlockRequestedAt: string | null, revisionRequestedAt: string | null = null) =>
    ({
        flightsObj: null,
        contractsObj: null,
        isMapping: false,
        revisionRequestedAt,
        lineMaintenancesObj: { id: 1, unlockRequestedAt },
    }) as unknown as DoneOrMappedItem;

describe("mapDoneOrMappedToFlightItem timestamps", () => {
    it("reads a timestamp without an offset as UTC", () => {
        const flight = mapDoneOrMappedToFlightItem(item("2026-11-25T12:17:21.196279"));
        expect(flight.unlockRequestedAt).toBe("2026-11-25T12:17:21.196Z");
    });

    it("keeps the instant of a timestamp that has an offset", () => {
        const flight = mapDoneOrMappedToFlightItem(item(null, "2026-11-25T18:09:19.203805+07:00"));
        expect(flight.revisionRequestedAt).toBe("2026-11-25T11:09:19.203Z");
    });

    it("leaves a missing timestamp empty", () => {
        const flight = mapDoneOrMappedToFlightItem(item(null));
        expect(flight.unlockRequestedAt).toBeNull();
        expect(flight.revisionRequestedAt).toBeNull();
    });
});

describe("buildListDoneOrMappedRequest", () => {
    const dates = { dateStart: "2026-12-01", dateEnd: "2026-12-11" };

    it("sends every selected mapping status", () => {
        const request = buildListDoneOrMappedRequest({ ...dates, mappingStatusList: ["NONE", "REVISED"] }, 1, 50);
        expect(request.mappingStatus).toEqual(["NONE", "REVISED"]);
    });

    it("sends an empty list when no mapping status is selected", () => {
        expect(buildListDoneOrMappedRequest(dates, 1, 50).mappingStatus).toEqual([]);
    });
});
