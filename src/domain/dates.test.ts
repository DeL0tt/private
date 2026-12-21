import { describe, expect, it } from 'vitest'
import { addDays, daysBetween, localIsoDate, slotsInRange } from './dates'
import { MEALS } from './types'

describe('Kalendertage', () => {
  it('rechnet über Monats-, Jahres- und Zeitumstellungsgrenzen', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
    expect(daysBetween('2027-03-27', '2027-03-29')).toBe(2)
    expect(localIsoDate(new Date(2027, 0, 3, 23, 59))).toBe('2027-01-03')
  })
  it('lehnt ungültige Daten ab', () => {
    expect(() => addDays('morgen', 1)).toThrow(RangeError)
  })
})

describe('slotsInRange', () => {
  it('ergibt 14 Felder von Sonntagabend bis Freitagfrüh', () => {
    const slots = slotsInRange(
      { date: '2027-01-03', meal: 'dinner' },
      { date: '2027-01-08', meal: 'breakfast' },
      MEALS,
    )
    expect(slots).toHaveLength(14)
    expect(slots[0]).toEqual({ date: '2027-01-03', meal: 'dinner' })
    expect(slots.at(-1)).toEqual({ date: '2027-01-08', meal: 'breakfast' })
  })
  it('berücksichtigt nur selbst versorgte Mahlzeiten', () => {
    const slot = { date: '2027-01-04', meal: 'breakfast' } as const
    expect(slotsInRange(slot, { date: '2027-01-05', meal: 'dinner' }, ['dinner'])).toHaveLength(2)
  })
})
