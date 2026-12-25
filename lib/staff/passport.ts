/** Days before expiry from which a passport counts as expiring soon (6 months). */
export const PASSPORT_EXPIRING_DAYS = 180

/**
 * Passport validity on `today` from its expiry (YYYY-MM-DD or ISO date-time):
 * expired after the expiry day, expiring within PASSPORT_EXPIRING_DAYS, otherwise valid.
 * Null when there is no usable date.
 */
export type PassportStatus = 'expired' | 'expiring' | 'valid'

export function passportStatus(expiry: string | null | undefined, today: Date = new Date()): PassportStatus | null {
    if (!expiry || expiry === '-') return null
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(expiry)
    if (!m) return null
    const end = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
    const start = new Date(today.getFullYear(), today.getMonth(), today.getDate())
    const days = Math.round((end.getTime() - start.getTime()) / 86400000)
    if (days < 0) return 'expired'
    return days <= PASSPORT_EXPIRING_DAYS ? 'expiring' : 'valid'
}
