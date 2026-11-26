import { FlightFormData } from "@/lib/api/hooks/uselineMaintenancesQueryThfByFlightId";
import type { Step1FormInputs } from "./types";

// Time formatting utilities
const SEND_HHMM = false;

export const toHHmm = (t?: string) =>
  t ? (t.includes(":") ? t.replace(":", "") : t) : "";

export const sendTime = (t?: string) =>
  SEND_HHMM ? toHHmm(t) : (t ?? "");

// Default values for new form (create mode)
export const getDefaultValues = (): Step1FormInputs => ({
  // Airlines Info
  customer: null,
  station: null,
  acReg: '',
  acTypeCode: null,
  routeFrom: null,
  routeTo: null,

  // Aircraft-Engine
  series: '',
  engineCode: '',

  // Arrival (UTC Time)
  flightArrival: '',
  arrivalDate: '',
  sta: '',
  ataDate: '',
  ata: '',

  // Departure (UTC Time)
  flightDeparture: '',
  departureDate: '',
  std: '',
  atdDate: '',
  atd: '',

  // THF Document Info
  thfNumber: '',
  bay: '',
  status: null,
  note: '',
});

// Sanitize form data from API (update mode)
export const sanitizeFormData = (existingData: FlightFormData): Step1FormInputs => {
  console.log('[sanitizeFormData] routeFrom:', existingData.routeFrom, 'routeTo:', existingData.routeTo);
  return ({
    // Airlines Info
    customer: existingData.customer || null,
    station: existingData.station || null,
    acReg: existingData.acReg || '',
    acTypeCode: existingData.acTypeCode || null,
    routeFrom: existingData.routeFrom || null,
    routeTo: existingData.routeTo || null,

    // Aircraft-Engine
    series: (existingData as any).series || '',
    engineCode: (existingData as any).engineCode || '',

    // Arrival (UTC Time)
    flightArrival: existingData.flightArrival || '',
    arrivalDate: existingData.arrivalDate || '',
    sta: existingData.sta || '',
    ataDate: existingData.ataDate || '',
    ata: existingData.ata || '',

    // Departure (UTC Time)
    flightDeparture: existingData.flightDeparture || '',
    departureDate: existingData.departureDate || '',
    std: existingData.std || '',
    atdDate: existingData.atdDate || '',
    atd: existingData.atd || '',

    // THF Document Info
    thfNumber: existingData.thfNumber || '',
    bay: existingData.bay || '',
    status: existingData.status || null,
    note: existingData.note || '',
  });
}
