"use client";

import type { ReactNode } from "react";
import type { Control, FieldErrors, UseFormRegister } from "react-hook-form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FieldError } from "@/components/ui/field-error";
import { cn } from "@/lib/utils";
import { DateTimeField } from "../FlightStep/FormFields";

interface FlightScheduleFieldsProps {
  register: UseFormRegister<any>;
  control: Control<any>;
  errors: FieldErrors<any>;
  /**
   * Replaces the date inputs when the dates come from a recurrence pattern.
   * ATA / ATD are hidden then: a recurring entry only saves STA / STD.
   */
  scheduledDates?: { arrival: string; departure: string };
}

const requiredMark = <span className="text-red-500 font-bold">*</span>;

const scheduledDate = (text: string) => (
  <div className="h-9 px-3 rounded-md border border-purple-200 bg-purple-50/60 text-xs text-purple-700 flex items-center font-medium">
    {text}
  </div>
);

/**
 * Arrival and Departure inputs of the Add / Edit Flight dialogs, in local time.
 * Form fields: `flightArrival`, `arrivalDate`, `sta`, `ataDate`, `ata`,
 * `flightDeparture`, `departureDate`, `std`, `atdDate`, `atd`.
 */
export function FlightScheduleFields({ register, control, errors, scheduledDates }: FlightScheduleFieldsProps) {
  const message = (name: string) => errors[name]?.message as string | undefined;

  const dateTime = (label: ReactNode, dateName: string, timeName: string, dateText?: string) => (
    <DateTimeField
      label={label}
      dateName={dateName}
      timeName={timeName}
      control={control}
      dateError={message(dateName)}
      timeError={message(timeName)}
      dateContent={dateText ? scheduledDate(dateText) : undefined}
    />
  );

  const flightNo = (name: string, required?: boolean) => (
    <div className="space-y-1">
      <Label htmlFor={name}>Flight No {required && requiredMark}</Label>
      <Input
        {...register(name)}
        id={name}
        placeholder="Flight No"
        autoComplete="off"
        className={cn(errors[name] && "border-red-500 focus-visible:ring-red-500")}
      />
      <FieldError msg={message(name)} />
    </div>
  );

  const column = (title: string, dotClassName: string, children: ReactNode) => (
    <div>
      <h4 className="text-sm font-semibold mb-2 text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
        <span className={cn("w-2 h-2 rounded-full", dotClassName)}></span>
        {title}
      </h4>
      <div className="space-y-4">{children}</div>
    </div>
  );

  return (
    <div className="grid lg:grid-cols-2 gap-6">
      {column(
        "Arrival (Local Time)",
        "bg-blue-600",
        <>
          {flightNo("flightArrival", true)}
          {dateTime(<>STA (Local) {requiredMark}</>, "arrivalDate", "sta", scheduledDates?.arrival)}
          {!scheduledDates && dateTime("ATA (Local)", "ataDate", "ata")}
        </>
      )}
      {column(
        "Departure (Local Time)",
        "bg-indigo-600",
        <>
          {flightNo("flightDeparture")}
          {dateTime(<>STD (Local) {requiredMark}</>, "departureDate", "std", scheduledDates?.departure)}
          {!scheduledDates && dateTime("ATD (Local)", "atdDate", "atd")}
        </>
      )}
    </div>
  );
}
