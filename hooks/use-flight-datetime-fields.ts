"use client";

import { useEffect, useRef } from "react";
import type { UseFormReturn } from "react-hook-form";
import { FLIGHT_DATETIME_FIELDS } from "@/lib/flight-datetime-validation";

type Form = Pick<UseFormReturn<any>, "watch" | "setValue" | "trigger"> & { isSubmitted: boolean };

const ACTUAL_DATE_LINKS = [
  { scheduled: "arrivalDate", actualDate: "ataDate", actualTime: "ata" },
  { scheduled: "departureDate", actualDate: "atdDate", actualTime: "atd" },
] as const;

/**
 * Behaviour of the STA / ATA / STD / ATD date + time fields:
 * - an actual date without a time (not recorded yet) follows its scheduled date;
 * - after a submit attempt every change re-checks all of them, because the rules compare fields.
 * Fields must be named `arrivalDate`, `sta`, `ataDate`, `ata`, `departureDate`, `std`, `atdDate`, `atd`.
 * Call it before any effect that `reset()`s the form, so the loaded values are seen.
 */
export function useFlightDateTimeFields({ watch, setValue, trigger, isSubmitted }: Form) {
  const scheduledDatesRef = useRef({ arrivalDate: watch("arrivalDate"), departureDate: watch("departureDate") });

  useEffect(() => {
    const sub = watch((values, { name }) => {
      ACTUAL_DATE_LINKS.forEach(({ scheduled, actualDate, actualTime }) => {
        const previous = scheduledDatesRef.current[scheduled];
        const next = values[scheduled] ?? "";
        scheduledDatesRef.current[scheduled] = next;
        if (name !== scheduled || values[actualTime]) return;
        if (!values[actualDate] || values[actualDate] === previous) setValue(actualDate, next);
      });
    });
    return () => sub.unsubscribe();
  }, [watch, setValue]);

  const dateTimeKey = watch(FLIGHT_DATETIME_FIELDS).join("|");
  useEffect(() => {
    if (isSubmitted) trigger(FLIGHT_DATETIME_FIELDS);
  }, [dateTimeKey, isSubmitted, trigger]);
}
