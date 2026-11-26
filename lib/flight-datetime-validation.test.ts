import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
    getFlightDateTimeErrors,
    followStartDate,
    getFlightTimeOrderErrors,
    getScheduleEditErrors,
    getOrderErrorField,
    refineFlightDateTimes,
    refineRecurringFlightTimes,
} from "./flight-datetime-validation";

const text = z.string().optional();
const schema = z
    .object({
        arrivalDate: text, sta: text, ataDate: text, ata: text,
        departureDate: text, std: text, atdDate: text, atd: text,
    })
    .superRefine(refineFlightDateTimes);

const valid = {
    arrivalDate: "19/11/2026", sta: "17:00", ataDate: "19/11/2026", ata: "17:10",
    departureDate: "19/11/2026", std: "21:00", atdDate: "19/11/2026", atd: "21:05",
};

const errors = (values: Partial<typeof valid>) => {
    const result = schema.safeParse({ ...valid, ...values });
    return result.success ? {} : Object.fromEntries(result.error.issues.map((i) => [i.path[0], i.message]));
};

describe("refineFlightDateTimes", () => {
    it("accepts a normal turnaround", () => {
        expect(errors({})).toEqual({});
    });

    it("accepts an overnight turnaround on separate dates", () => {
        expect(errors({ sta: "23:30", ata: "23:50", departureDate: "20/11/2026", std: "01:00", atdDate: "20/11/2026", atd: "01:20" })).toEqual({});
    });

    it("accepts an actual arrival on the day after the scheduled one", () => {
        expect(errors({ sta: "23:30", ataDate: "20/11/2026", ata: "00:15", std: "23:45", atdDate: "20/11/2026", atd: "01:00" })).toEqual({});
    });

    it("rejects STD before STA", () => {
        expect(errors({ std: "16:59" })).toEqual({ std: "STD cannot be before STA" });
    });

    it("rejects ATD before ATA", () => {
        expect(errors({ ata: "05:00", atd: "04:00" })).toEqual({ atd: "ATD cannot be before ATA" });
    });

    it("compares dates across a month boundary", () => {
        expect(errors({ arrivalDate: "01/12/2026", departureDate: "30/11/2026", ata: "", atd: "" })).toEqual({ std: "STD cannot be before STA" });
    });

    it("treats an actual date without a time as not recorded", () => {
        expect(errors({ ata: "", atd: "" })).toEqual({});
    });

    it("requires a date when an actual time is entered", () => {
        expect(errors({ ataDate: "", atdDate: "" })).toEqual({ ataDate: "ATA date is required", atdDate: "ATD date is required" });
    });

    it.each(["31/02/2026", "19/13/2026", "19/11/0202", "19-11-2026"])("rejects the date %s", (arrivalDate) => {
        expect(errors({ arrivalDate })).toEqual({ arrivalDate: "Invalid date (DD-MMM-YYYY)" });
    });

    it.each(["5", "12", "24:00", "12:60"])("rejects the time %s", (ata) => {
        expect(errors({ ata })).toEqual({ ata: "Invalid time (HH:mm, 24-hour)" });
    });
});

describe("getFlightTimeOrderErrors (saved flight)", () => {
    const saved = {
        arrivalStaDate: "2026-11-19 17:00", arrivalAtaDate: "2026-11-19 05:00",
        departureStdDate: "2026-11-19 21:00", departureAtdDate: "2026-11-19 04:00",
    };

    it("reports ATD before ATA", () => {
        expect(getFlightTimeOrderErrors(saved)).toEqual(["ATD cannot be before ATA"]);
    });

    it("reports both rules, also for ISO strings", () => {
        expect(getFlightTimeOrderErrors({ ...saved, departureStdDate: "2026-11-19T16:00:00Z" })).toEqual([
            "STD cannot be before STA", "ATD cannot be before ATA",
        ]);
    });

    it("accepts a later actual departure and ignores missing values", () => {
        expect(getFlightTimeOrderErrors({ ...saved, departureAtdDate: "2026-11-20 04:00" })).toEqual([]);
        expect(getFlightTimeOrderErrors({ ...saved, departureAtdDate: "" })).toEqual([]);
        expect(getFlightTimeOrderErrors(null)).toEqual([]);
    });

    it("maps a message back to its form field", () => {
        expect(getOrderErrorField("ATD cannot be before ATA")).toBe("atd");
        expect(getOrderErrorField("STD cannot be before STA")).toBe("std");
        expect(getOrderErrorField("Missing fields: flights.acReg")).toBeNull();
    });
});

describe("refineRecurringFlightTimes", () => {
    const recurring = (values: Partial<typeof valid>, departureNextDay = false) => {
        const result = z
            .object({ sta: text, std: text, ata: text, atd: text, arrivalDate: text, departureDate: text })
            .superRefine((data, ctx) => refineRecurringFlightTimes(data, departureNextDay, ctx))
            .safeParse(values);
        return result.success ? {} : Object.fromEntries(result.error.issues.map((i) => [i.path[0], i.message]));
    };

    it("rejects STD before STA on a same-day pattern", () => {
        expect(recurring({ sta: "23:00", std: "01:00" })).toEqual({ std: "STD cannot be before STA" });
    });

    it("accepts the same times when departure is the next day", () => {
        expect(recurring({ sta: "23:00", std: "01:00" }, true)).toEqual({});
    });

    it("rejects an invalid time", () => {
        expect(recurring({ sta: "25:00", std: "" })).toEqual({ sta: "Invalid time (HH:mm, 24-hour)" });
    });

    it("ignores the form's dates and the actual times, which a pattern does not use", () => {
        expect(recurring({ sta: "10:00", std: "12:00", ata: "23:00", atd: "01:00", arrivalDate: "20/11/2026", departureDate: "19/11/2026" })).toEqual({});
    });
});

describe("getFlightDateTimeErrors", () => {
    it("returns the messages for a set of values", () => {
        expect(getFlightDateTimeErrors({ ...valid, departureDate: "18/11/2026" })).toEqual(["STD cannot be before STA"]);
    });

    it("returns nothing for valid values", () => {
        expect(getFlightDateTimeErrors(valid)).toEqual([]);
    });
});

describe("followStartDate", () => {
    it("fills an empty End Date with the Start Date", () => {
        expect(followStartDate("20/11/2026", "", "")).toBe("20/11/2026");
    });

    it.each(["20/11/0002", "20/11/0202", "2", "31/02/2026"])("does not copy the incomplete or invalid Start Date %s", (start) => {
        expect(followStartDate(start, "", "")).toBe("");
    });

    it("keeps following while the End Date is the one that was filled in", () => {
        expect(followStartDate("25/11/2026", "20/11/2026", "20/11/2026")).toBe("25/11/2026");
    });

    it("keeps an End Date the user chose", () => {
        expect(followStartDate("25/11/2026", "30/11/2026", "20/11/2026")).toBe("30/11/2026");
    });

    it("keeps the End Date while the Start Date is being retyped", () => {
        expect(followStartDate("25/11/0002", "20/11/2026", "20/11/2026")).toBe("20/11/2026");
    });
});

describe("getScheduleEditErrors", () => {
    // As the flight API returns them (UTC)
    const flight = { arrivalStaDate: "2026-11-18T21:00:00", departureStdDate: "2026-11-19T06:00:00" };

    it("rejects an STD moved before STA", () => {
        expect(getScheduleEditErrors("std", "2026-11-18 20:00", flight)).toEqual(["STD cannot be before STA"]);
    });

    it("rejects an STA moved after STD", () => {
        expect(getScheduleEditErrors("sta", "2026-11-19 07:00", flight)).toEqual(["STD cannot be before STA"]);
    });

    it("accepts an STD equal to or after STA", () => {
        expect(getScheduleEditErrors("std", "2026-11-18 21:00", flight)).toEqual([]);
        expect(getScheduleEditErrors("std", "2026-11-19 02:00", flight)).toEqual([]);
    });

    it("accepts a value when the other one is not recorded", () => {
        expect(getScheduleEditErrors("std", "2026-11-18 20:00", { arrivalStaDate: null })).toEqual([]);
    });

    it("has no order rule for ETA", () => {
        expect(getScheduleEditErrors("eta", "2026-11-25 00:00", flight)).toEqual([]);
    });

    it("ignores ATA / ATD, which cannot be changed from this edit", () => {
        const wrongActuals = { ...flight, arrivalAtaDate: "2026-11-19T05:00:00", departureAtdDate: "2026-11-19T04:00:00" };
        expect(getScheduleEditErrors("std", "2026-11-19 02:00", wrongActuals)).toEqual([]);
    });
});
