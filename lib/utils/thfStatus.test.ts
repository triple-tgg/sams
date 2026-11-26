import { describe, expect, it } from "vitest";
import { getThfIndicator, getThfRevisionRequest, getThfStatus, rememberThfRevisionRequest } from "./thfStatus";

describe("getThfStatus", () => {
    it("falls back to isMapping when the API sends no mapping status", () => {
        expect(getThfStatus({ isMapping: true }).mappingStatus).toBe("MAPPED");
        expect(getThfStatus({ isMapping: false }).mappingStatus).toBe("NONE");
    });

    it("prefers the API mapping status over isMapping", () => {
        expect(getThfStatus({ mappingStatus: "REVISED", isMapping: true }).mappingStatus).toBe("REVISED");
    });

    it("flags a pending unlock request from the THF state", () => {
        const status = getThfStatus({ state: "pending_unlock", mappingStatus: "MAPPED" });
        expect(status.isPendingUnlock).toBe(true);
        expect(status.isRevisionRequired).toBe(false);
    });

    it("flags a revision from either the THF state or the mapping status", () => {
        expect(getThfStatus({ state: "revision_required" }).isRevisionRequired).toBe(true);
        expect(getThfStatus({ state: "save", mappingStatus: "REVISION_REQUESTED" }).isRevisionRequired).toBe(true);
    });

    it("treats the locked state as LOCKED when the API sends no mapping status", () => {
        expect(getThfStatus({ state: "locked", mappingStatus: null, isMapping: true })).toMatchObject({ mappingStatus: "LOCKED", isLocked: true });
        expect(getThfStatus({ state: "locked", isMapping: false }).isLocked).toBe(true);
    });

    it("lets the locked state win over another mapping status", () => {
        expect(getThfStatus({ state: "locked", mappingStatus: "MAPPED" }).mappingStatus).toBe("LOCKED");
    });

    it("treats LOCKED as final", () => {
        const status = getThfStatus({ state: "pending_unlock", mappingStatus: "LOCKED" });
        expect(status).toMatchObject({ isLocked: true, isPendingUnlock: false, isRevisionRequired: false });
    });
});

describe("getThfIndicator", () => {
    it.each(["save", "submitted"])("shows a %s THF as done", (state) => {
        expect(getThfIndicator({ state })).toBe("done");
    });

    it("shows any other state as draft", () => {
        expect(getThfIndicator({ state: "draft" })).toBe("draft");
    });

    it("shows a pending unlock request", () => {
        expect(getThfIndicator({ state: "pending_unlock", mappingStatus: "MAPPED" })).toBe("pending_unlock");
    });

    it("shows a requested revision from either field, even when the state still says save", () => {
        expect(getThfIndicator({ state: "revision_required" })).toBe("revision_required");
        expect(getThfIndicator({ state: "save", mappingStatus: "REVISION_REQUESTED" })).toBe("revision_required");
    });

    it("shows LOCKED before anything else", () => {
        expect(getThfIndicator({ state: "save", mappingStatus: "LOCKED" })).toBe("locked");
    });
});

describe("getThfRevisionRequest", () => {
    const requested = {
        mappingStatus: "REVISION_REQUESTED",
        revisionReason: "Wrong man-hours",
        revisionCategory: "Manpower",
        revisionRequestedBy: "Accounting Department",
        revisionRequestedAt: "2026-11-26T09:17:45.886124+00:00",
    };
    const staleRow = { state: "revision_required", mappingStatus: "REVISION_REQUESTED", revisionReason: "Old reason" };
    const details = {
        reason: "Wrong man-hours",
        category: "Manpower",
        requestedBy: "Accounting Department",
        requestedAt: "2026-11-26T09:17:45.886124+00:00",
    };

    it("reads the request from the line maintenance", () => {
        expect(getThfRevisionRequest(requested, { state: "save", mappingStatus: "MAPPED" })).toEqual(details);
    });

    it("prefers the line maintenance details over the list row", () => {
        expect(getThfRevisionRequest(requested, staleRow)).toEqual(details);
    });

    it("drops the request when the line maintenance is past it, even if the list row still shows it", () => {
        expect(getThfRevisionRequest({ mappingStatus: "REVISED" }, staleRow)).toBeNull();
    });

    it.each([null, undefined, { mappingStatus: null }])("falls back to the list row when the line maintenance is %j", (lineMaintenance) => {
        expect(getThfRevisionRequest(lineMaintenance, staleRow)).toMatchObject({ reason: "Old reason" });
    });

    it("returns null when neither source has a request", () => {
        expect(getThfRevisionRequest(null, { state: "save", mappingStatus: "MAPPED" })).toBeNull();
        expect(getThfRevisionRequest(null, null)).toBeNull();
    });
});

describe("rememberThfRevisionRequest", () => {
    const request = { reason: "Wrong man-hours", category: "Manpower", requestedBy: "Accounting", requestedAt: "2026-11-26T09:17:45Z" };
    const loaded = { isOpen: true, flightInfosId: 4, isDetailLoaded: true, request };
    const remembered = { flightInfosId: 4, request };

    it("keeps the request after the server has ended it", () => {
        const first = rememberThfRevisionRequest(null, loaded);
        expect(first).toEqual(remembered);
        expect(rememberThfRevisionRequest(first, { ...loaded, request: null })).toBe(first);
    });

    it("keeps the request while the flight detail reloads", () => {
        expect(rememberThfRevisionRequest(remembered, { ...loaded, isDetailLoaded: false, request: null })).toBe(remembered);
    });

    it("doesn't keep a request seen before the flight detail loaded", () => {
        expect(rememberThfRevisionRequest(null, { ...loaded, isDetailLoaded: false })).toBeNull();
    });

    it("takes a newer request", () => {
        const newer = { ...request, reason: "Missing attachment" };
        expect(rememberThfRevisionRequest(remembered, { ...loaded, request: newer })?.request).toEqual(newer);
    });

    it("returns the same value for an unchanged request, so the form doesn't re-render forever", () => {
        expect(rememberThfRevisionRequest(remembered, { ...loaded, request: { ...request } })).toBe(remembered);
    });

    it.each([
        { isOpen: false },
        { flightInfosId: null },
    ])("forgets the request when the form closes (%j)", (closed) => {
        expect(rememberThfRevisionRequest(remembered, { ...loaded, ...closed })).toBeNull();
    });

    it("doesn't carry the request to another flight", () => {
        expect(rememberThfRevisionRequest(remembered, { ...loaded, flightInfosId: 5, request: null })).toBeNull();
    });
});
