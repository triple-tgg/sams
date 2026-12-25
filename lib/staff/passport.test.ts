import { describe, expect, it } from 'vitest'
import { passportStatus } from './passport'

describe('passportStatus', () => {
    const today = new Date(2026, 11, 25)

    it('is null without a usable date', () => {
        expect(passportStatus(null, today)).toBeNull()
        expect(passportStatus('-', today)).toBeNull()
        expect(passportStatus('not a date', today)).toBeNull()
    })

    it('counts the expiry day itself as still valid', () => {
        expect(passportStatus('2026-12-24', today)).toBe('expired')
        expect(passportStatus('2026-12-25', today)).toBe('expiring')
    })

    it('marks the last 180 days as expiring soon', () => {
        expect(passportStatus('2027-06-23', today)).toBe('expiring') // 180 days
        expect(passportStatus('2027-06-24', today)).toBe('valid') // 181 days
    })

    it('reads ISO date-times from the API', () => {
        expect(passportStatus('2031-01-01T00:00:00', today)).toBe('valid')
    })
})
