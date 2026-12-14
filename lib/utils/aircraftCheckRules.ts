/** Ignore case, spaces and punctuation, so "On-Call" and "On Call" are the same sub type. */
const normalize = (subType: string) => subType.toLowerCase().replace(/[^a-z]/g, '')

/** The only sub types a TR-Transit check may have together. */
const ALLOWED_PAIRS = [
  ['assistance', 'marshalling'],
  ['fullhandling', 'marshalling'],
]

/** TR-Transit: one sub type, or Marshalling with either Assistance or Full Handling. */
export const isAllowedTRSubTypes = (subTypes: string[]) => {
  if (subTypes.length === 1) return true
  const selected = subTypes.map(normalize).sort()
  return ALLOWED_PAIRS.some((pair) => pair.length === selected.length && pair.every((name, i) => name === selected[i]))
}

/**
 * The selection after ticking or unticking a sub type of a TR-Transit check.
 * Ticking one that can't be combined replaces what was selected.
 */
export const toggleTRSubType = (current: string[], subType: string, checked: boolean) => {
  const others = current.filter((selected) => selected !== subType)
  if (!checked) return others

  const next = [...others.filter((selected) => isAllowedTRSubTypes([selected, subType])), subType]
  return isAllowedTRSubTypes(next) ? next : [subType]
}
