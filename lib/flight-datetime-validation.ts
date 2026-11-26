import dayjs from 'dayjs'
import { z, type RefinementCtx } from 'zod'
import '@/lib/dayjs' // UTC plugin

/** Flight date + time form fields. Dates are "DD/MM/YYYY", times "HH:mm", all in the same timezone. */
const FLIGHT_DATETIMES = [
  { label: 'STA', dateField: 'arrivalDate', timeField: 'sta' },
  { label: 'ATA', dateField: 'ataDate', timeField: 'ata' },
  { label: 'STD', dateField: 'departureDate', timeField: 'std' },
  { label: 'ATD', dateField: 'atdDate', timeField: 'atd' },
] as const

type Label = (typeof FLIGHT_DATETIMES)[number]['label']
type Field = (typeof FLIGHT_DATETIMES)[number]['dateField' | 'timeField']

export const FLIGHT_DATETIME_FIELDS: Field[] = FLIGHT_DATETIMES.flatMap((d) => [d.dateField, d.timeField])

/** A departure value that must not be earlier than its arrival counterpart. */
const ORDER_RULES: { earlier: Label; later: Label; errorField: Field }[] = [
  { earlier: 'STA', later: 'STD', errorField: 'std' },
  { earlier: 'ATA', later: 'ATD', errorField: 'atd' },
]

const orderMessage = ({ earlier, later }: (typeof ORDER_RULES)[number]) => `${later} cannot be before ${earlier}`

/** Broken order rules, given each value as a comparable number (undefined = not recorded). */
const findOrderErrors = (instants: Partial<Record<Label, number>>) =>
  ORDER_RULES.filter(({ earlier, later }) => {
    const from = instants[earlier]
    const to = instants[later]
    return from !== undefined && to !== undefined && to < from
  }).map((rule) => ({ field: rule.errorField, message: orderMessage(rule) }))

/** The form field an order message belongs to, or null for any other message. */
export const getOrderErrorField = (message: string): Field | null =>
  ORDER_RULES.find((rule) => orderMessage(rule) === message)?.errorField ?? null

/** Order check for the datetimes saved on a flight (UTC strings from the API). Returns the messages. */
export function getFlightTimeOrderErrors(
  flight:
    | {
        arrivalStaDate?: string | null
        arrivalAtaDate?: string | null
        departureStdDate?: string | null
        departureAtdDate?: string | null
      }
    | null
    | undefined,
): string[] {
  const instant = (value?: string | null) => {
    const parsed = value ? dayjs.utc(value) : null
    return parsed?.isValid() ? parsed.valueOf() : undefined
  }
  return findOrderErrors({
    STA: instant(flight?.arrivalStaDate),
    ATA: instant(flight?.arrivalAtaDate),
    STD: instant(flight?.departureStdDate),
    ATD: instant(flight?.departureAtdDate),
  }).map((error) => error.message)
}

/**
 * Order check for changing one scheduled time (UTC string) of a saved flight. Only STA against STD:
 * ETA has no order rule, and ATA / ATD can't be corrected from such an edit so they must not block it.
 */
export function getScheduleEditErrors(
  field: 'sta' | 'std' | 'eta',
  value: string,
  flight: { arrivalStaDate?: string | null; departureStdDate?: string | null },
): string[] {
  if (field === 'eta') return []
  return getFlightTimeOrderErrors({
    arrivalStaDate: field === 'sta' ? value : flight.arrivalStaDate,
    departureStdDate: field === 'std' ? value : flight.departureStdDate,
  })
}

/** Milliseconds of a "DD/MM/YYYY" date, or null when it isn't a real calendar date. */
const parseDate = (value: string): number | null => {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value)
  if (!match) return null
  const [day, month, year] = match.slice(1).map(Number)
  if (year < 2000 || year > 2099) return null
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCDate() === day && date.getUTCMonth() === month - 1 ? date.getTime() : null
}

/** Milliseconds since midnight of a 24-hour "HH:mm" time, or null when invalid. */
const parseTime = (value: string): number | null => {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value)
  return match ? (Number(match[1]) * 60 + Number(match[2])) * 60_000 : null
}

/**
 * Format and order checks for STA / ATA / STD / ATD.
 * "Required" for STA and STD stays in the form schema. An actual (ATA / ATD) is optional:
 * a date without a time means "not recorded yet", a time without a date is an error.
 */
export function refineFlightDateTimes(data: Partial<Record<Field, string>>, ctx: RefinementCtx) {
  const instants: Partial<Record<Label, number>> = {}
  const addError = (field: Field, message: string) =>
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: [field], message })

  for (const { label, dateField, timeField } of FLIGHT_DATETIMES) {
    const dateValue = data[dateField]?.trim() ?? ''
    const timeValue = data[timeField]?.trim() ?? ''
    const day = parseDate(dateValue)
    const time = parseTime(timeValue)

    if (dateValue && day === null) addError(dateField, 'Invalid date (DD-MMM-YYYY)')
    if (timeValue && time === null) addError(timeField, 'Invalid time (HH:mm, 24-hour)')
    if ((label === 'ATA' || label === 'ATD') && timeValue && !dateValue) addError(dateField, `${label} date is required`)

    if (day !== null && time !== null) instants[label] = day + time
  }

  findOrderErrors(instants).forEach(({ field, message }) => addError(field, message))
}

/** The messages `refineFlightDateTimes` would raise, for values edited outside a form. */
export function getFlightDateTimeErrors(data: Partial<Record<Field, string>>): string[] {
  const messages: string[] = []
  refineFlightDateTimes(data, { path: [], addIssue: (issue) => messages.push(issue.message ?? '') })
  return messages
}

/**
 * Recurring entry only collects times: the dates come from the pattern, and only STA / STD are saved.
 */
export function refineRecurringFlightTimes(
  { sta, std }: Partial<Record<Field, string>>,
  departureNextDay: boolean,
  ctx: RefinementCtx,
) {
  const arrivalDate = '01/01/2000'
  const departureDate = departureNextDay ? '02/01/2000' : arrivalDate
  refineFlightDateTimes({ arrivalDate, sta, departureDate, std }, ctx)
}

/**
 * Recurring entry: the End Date to show after the Start Date changes. It follows a complete Start Date
 * until the user picks another End Date. A half-typed date (e.g. year 0002) is never copied.
 */
export function followStartDate(startDate: string, endDate: string, filledEndDate: string): string {
  const canFollow = !endDate || endDate === filledEndDate
  return canFollow && parseDate(startDate) !== null ? startDate : endDate
}
