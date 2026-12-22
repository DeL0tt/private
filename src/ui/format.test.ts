import { describe, expect, it } from 'vitest'
import { t, tn } from '../i18n'
import { amountInput, formatAmount, formatDay, formatMoney, moneyInput, nextMonday, parseAmount, parseMoney } from './format'

describe('Anzeige', () => {
  it('formatiert Geld, Mengen, Tage und Mehrzahl auf Deutsch', () => {
    expect(formatMoney(3500).replace(/\s/g, ' ')).toBe('35 €')
    expect(formatMoney(3550).replace(/\s/g, ' ')).toBe('35,50 €')
    expect(formatAmount(750, 'g')).toBe('750 g')
    expect(formatAmount(1500, 'g')).toBe('1,5 kg')
    expect(formatDay('2027-01-03')).toBe('Sonntag, 3.1.')
    expect(t('plan.shopping', { date: 'Samstag' })).toBe('Einkauf am Samstag')
    expect([tn('portions', 1), tn('portions', 3)]).toEqual(['1 Portion', '3 Portionen'])
  })
})

describe('Eingabe', () => {
  it('liest Beträge ohne Rundungsfehler', () => {
    expect(['35', '35,5', '1,79', '0.29', ' 4,00 '].map(parseMoney)).toEqual([3500, 3550, 179, 29, 400])
    expect(['', 'abc', '-3', '1,234', '1.000,00'].map(parseMoney)).toEqual([null, null, null, null, null])
  })
  it('liest Mengen', () => {
    expect(['1,5', '250', '-1', 'x', ''].map(parseAmount)).toEqual([1.5, 250, null, null, null])
  })
  it('schreibt Werte so, dass sie sich wieder lesen lassen', () => {
    expect([moneyInput(179), moneyInput(3500), moneyInput(null)]).toEqual(['1,79', '35', ''])
    expect([amountInput(0.5), amountInput(100 / 3), amountInput(null)]).toEqual(['0,5', '33,33', ''])
  })
  it('findet den nächsten Montag', () => {
    expect(['2026-12-20', '2026-12-21', '2026-12-22'].map(nextMonday)).toEqual(['2026-12-21', '2026-12-28', '2026-12-28'])
  })
})
