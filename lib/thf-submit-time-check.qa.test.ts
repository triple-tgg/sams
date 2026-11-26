import { describe, expect, it } from "vitest";
import { getFlightTimeOrderErrors } from "@/lib/flight-datetime-validation";
import { mergeAttachFiles } from "@/lib/attach-file-merge";
import {
    getFixTargetsForMessage,
    getMissingFlightTimeMessage,
    getStepForValidationMessage,
} from "@/app/[locale]/(protected)/flight/thf/create/components/AttachFile/utils";

/** Same combination as checkFlightTimes() in useAttachFileSubmission */
const submitTimeErrors = (flight: Parameters<typeof getMissingFlightTimeMessage>[0]) => {
    const missing = getMissingFlightTimeMessage(flight);
    return [...(missing ? [missing] : []), ...getFlightTimeOrderErrors(flight)];
};

// Values as returned by staging (GET /lineMaintenances/flightInfo) on 2026-11-26
const X002 = {
    arrivalFlightNo: "123",
    arrivalStaDate: "2026-11-19T17:00:00",
    arrivalAtaDate: "2026-11-19T05:00:00",
    departureFlightNo: "1244",
    departureStdDate: "2026-11-19T21:00:00",
    departureAtdDate: "2026-11-19T06:00:00",
};
const X003 = {
    arrivalFlightNo: "T-XX12",
    arrivalStaDate: "2026-11-19T21:05:00",
    arrivalAtaDate: "2026-11-19T10:00:00",
    departureFlightNo: "T-XX12",
    departureStdDate: "2026-11-19T19:00:00",
    departureAtdDate: "2026-11-19T20:00:00",
};

describe("THF Submit flight time check", () => {
    it("lets a complete flight in order go on to save (X-002)", () => {
        expect(submitTimeErrors(X002)).toEqual([]);
    });

    it("blocks STD before STA (X-003)", () => {
        expect(submitTimeErrors(X003)).toEqual(["STD cannot be before STA"]);
    });

    it("reports missing actual times and order errors together", () => {
        expect(submitTimeErrors({ ...X003, departureAtdDate: null })).toEqual([
            "Missing fields: flights.departureAtdDate",
            "STD cannot be before STA",
        ]);
    });

    it("sends an order error to the Flight Info step and highlights the field there only", () => {
        expect(getStepForValidationMessage("STD cannot be before STA")).toEqual({ step: 0, label: "Flight Info" });
        expect(getFixTargetsForMessage("ATD cannot be before ATA", 0)).toEqual([{ name: "atd", message: "ATD cannot be before ATA" }]);
        expect(getFixTargetsForMessage("ATD cannot be before ATA", 1)).toEqual([]);
    });
});

type F = { id: string | null; storagePath?: string; realName?: string; isDelete: boolean; status?: string };

describe("Attach File list across steps and reloads", () => {
    const saved = (id: string, extra: Partial<F> = {}): F => ({ id, storagePath: `https://s/${id}.pdf`, realName: `${id}.pdf`, isDelete: false, ...extra });

    it("keeps a file still uploading (no storage path yet) when the THF reloads", () => {
        const uploading: F = { id: "uploaded-1", storagePath: "", realName: "", isDelete: false, status: "uploading" };
        expect(mergeAttachFiles([saved("a")], [saved("a"), uploading])).toEqual([saved("a"), uploading]);
    });

    it("replaces an added file with the server copy after a real save", () => {
        const added: F = { id: "uploaded-1", storagePath: "https://s/new.pdf", realName: "new.pdf", isDelete: false };
        const afterSave = [saved("a"), saved("srv-7", { storagePath: "https://s/new.pdf", realName: "new.pdf" })];
        const merged = mergeAttachFiles(afterSave, [saved("a"), added]);
        expect(merged.map((f) => f.id)).toEqual(["a", "srv-7"]);
    });

    it("drops a saved deletion once the server no longer returns the file", () => {
        expect(mergeAttachFiles([], [saved("a", { isDelete: true })])).toEqual([]);
    });
});
