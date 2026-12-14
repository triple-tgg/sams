import { describe, expect, it } from 'vitest'
import { isAllowedTRSubTypes, toggleTRSubType } from './aircraftCheckRules'
import { servicesFormSchema } from '@/app/[locale]/(protected)/flight/thf/create/components/ServicesStep/schema'

const ALL = ['Assistance', 'Full Handling', 'On Call', 'Standby', 'Marshalling']

describe('isAllowedTRSubTypes', () => {
  it.each(ALL)('allows %s alone', (subType) => {
    expect(isAllowedTRSubTypes([subType])).toBe(true)
  })

  it('allows only Marshalling with Assistance or Full Handling as a pair, in any order', () => {
    const allowed = ALL.flatMap((a) => ALL.filter((b) => b !== a && isAllowedTRSubTypes([a, b])).map((b) => `${a} + ${b}`))
    expect(allowed).toEqual([
      'Assistance + Marshalling',
      'Full Handling + Marshalling',
      'Marshalling + Assistance',
      'Marshalling + Full Handling',
    ])
  })

  it('rejects none and three', () => {
    expect(isAllowedTRSubTypes([])).toBe(false)
    expect(isAllowedTRSubTypes(['Assistance', 'Full Handling', 'Marshalling'])).toBe(false)
  })
})

describe('toggleTRSubType', () => {
  it.each([
    [['Assistance'], 'Marshalling', ['Assistance', 'Marshalling']],
    [['Marshalling'], 'Full Handling', ['Marshalling', 'Full Handling']],
    [['Assistance'], 'Full Handling', ['Full Handling']],
    [['Standby'], 'Marshalling', ['Marshalling']],
    [['Assistance', 'Marshalling'], 'Full Handling', ['Marshalling', 'Full Handling']],
    [['Assistance', 'Marshalling'], 'On Call', ['On Call']],
    // Saved under the older rules
    [['Assistance', 'Full Handling'], 'Marshalling', ['Marshalling']],
  ])('%j, tick %s → %j', (current, subType, expected) => {
    expect(toggleTRSubType(current, subType, true)).toEqual(expected)
  })

  it('unticking leaves the other one', () => {
    expect(toggleTRSubType(['Assistance', 'Marshalling'], 'Assistance', false)).toEqual(['Marshalling'])
  })
})

describe('servicesFormSchema aircraft checks', () => {
  const messages = (maintenanceTypes: string, maintenanceSubTypes: string[]) =>
    servicesFormSchema
      .safeParse({ aircraftChecks: [{ maintenanceTypes, maintenanceSubTypes }] })
      .error?.issues.filter((issue) => issue.path[0] === 'aircraftChecks')
      .map((issue) => issue.message) ?? []

  it('accepts the allowed TR-Transit selections and rejects others', () => {
    expect(messages('TR-Transit', ['Standby'])).toEqual([])
    expect(messages('TR-Transit', ['Assistance', 'Marshalling'])).toEqual([])
    expect(messages('TR-Transit', [])).toEqual(['Select a sub type for TR-Transit Check'])
    expect(messages('TR-Transit', ['Standby', 'Marshalling'])).toEqual([
      'Only Marshalling can be combined, with Assistance or Full Handling',
    ])
  })

  it('needs no sub type for other maintenance types', () => {
    expect(messages('Weekly', [])).toEqual([])
  })
})
