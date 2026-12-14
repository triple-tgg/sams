import { describe, expect, it } from "vitest";
import type { PreInvoiceLog } from "@/lib/api/contract/preInvoiceLog";
import { buildPreInvoiceLogEvents } from "./preInvoiceLog";

const log = (id: number, action: string | null, values: Partial<PreInvoiceLog> = {}) =>
    ({ id, action, preInvoiceId: 7, createdDate: "2026-12-11T10:00:00", ...values }) as PreInvoiceLog;

describe("buildPreInvoiceLogEvents", () => {
    it("shows an old log and the new log after it as one save", () => {
        const [event, ...rest] = buildPreInvoiceLogEvents([
            log(2, "new", { marshalling: 60, weeklyCheck: 5, totalServicePrice: 65 }),
            log(1, "Old", { marshalling: 50, weeklyCheck: 5, totalServicePrice: 55 }),
        ]);
        expect(rest).toEqual([]);
        expect(event.log.id).toBe(2);
        expect(event.fields).toEqual([
            { key: "totalServicePrice", label: "Total Service Price", before: 55, after: 65 },
            { key: "marshalling", label: "Ground Services · Marshalling", before: 50, after: 60 },
        ]);
    });

    it("compares other logs with the version before them, newest first", () => {
        const events = buildPreInvoiceLogEvents([
            log(1, "create", { marshalling: 50, weeklyCheck: 0 }),
            log(2, "update", { marshalling: 60, weeklyCheck: null }),
        ]);
        expect(events.map((event) => [event.log.id, event.before?.id ?? null])).toEqual([[2, 1], [1, null]]);
        expect(events[0].fields.map((field) => field.key)).toEqual(["marshalling"]);
        // The first version lists what is set
        expect(events[1].fields.map((field) => field.key)).toEqual(["marshalling"]);
    });

    it("sorts by date before id", () => {
        const events = buildPreInvoiceLogEvents([log(1, "update", { createdDate: "2026-12-12T10:00:00" }), log(2, "update")]);
        expect(events.map((event) => event.log.id)).toEqual([1, 2]);
    });

    it("does not guess the values after an old log that has no new one", () => {
        const events = buildPreInvoiceLogEvents([log(1, "new", { marshalling: 50 }), log(2, "old", { marshalling: 60 })]);
        expect(events[0]).toMatchObject({ log: { id: 2 }, before: null });
    });

    it("handles no logs", () => expect(buildPreInvoiceLogEvents([])).toEqual([]));
});
