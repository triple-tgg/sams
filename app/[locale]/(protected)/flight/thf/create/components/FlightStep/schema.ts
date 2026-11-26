import { z } from 'zod'
import { refineRouteStation } from '@/lib/flight-route-validation'
import { refineFlightDateTimes } from '@/lib/flight-datetime-validation'

// Reusable schemas
const optionSchema = z.object({
  label: z.string(),
  value: z.string(),
})

const requiredOptionSchema = optionSchema.nullable().refine((val) => val !== null, {
  message: "This field is required",
})

const optionalOptionSchema = optionSchema.nullable().optional()

export const flightFormSchema = z.object({
  // Airlines Info - Required: customer, station, acTypeCode
  customer: optionSchema.nullable().refine((val) => val !== null, {
    message: "Customer/Airlines is required",
  }),
  station: optionSchema.nullable().refine((val) => val !== null, {
    message: "Station is required",
  }),
  acReg: z.string().optional(), // Optional
  acTypeCode: optionSchema.nullable().refine((val) => val !== null, {
    message: "A/C Type is required",
  }),
  routeFrom: optionalOptionSchema, // Optional
  routeTo: optionalOptionSchema, // Optional

  // Aircraft-Engine
  series: z.string().optional().default(''),
  engineCode: z.string().optional().default(''),

  // Arrival (UTC Time) - Required: flightArrival, STA date + time; Optional: ATA
  flightArrival: z.string().min(1, "Flight No is required"),
  arrivalDate: z.string().min(1, "STA date is required"),
  sta: z.string().min(1, "STA time is required"),
  ataDate: z.string().optional(),
  ata: z.string().optional(),

  // Departure (UTC Time) - Required: flightDeparture, STD date + time; Optional: ATD
  flightDeparture: z.string().min(1, "Flight No is required"),
  departureDate: z.string().min(1, "STD date is required"),
  std: z.string().min(1, "STD time is required"),
  atdDate: z.string().optional(),
  atd: z.string().optional(),

  // THF Document Info - Required: thfNumber; Optional: bay, status, note
  thfNumber: z.string().min(1, "THF Number is required"),
  bay: z.string().optional(), // Optional
  status: optionalOptionSchema, // Optional
  note: z.string().optional(), // Optional
}).superRefine((data, ctx) => {
  // Station must differ from Route From / Route To
  refineRouteStation(data, ctx)
  // Valid dates / times, and departure not before arrival
  refineFlightDateTimes(data, ctx)
})

export type FlightFormSchema = z.infer<typeof flightFormSchema>
