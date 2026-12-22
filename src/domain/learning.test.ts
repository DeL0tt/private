import { describe, expect, it } from 'vitest'
import { byId } from './demand'
import { ingredient, prices } from './fixtures'
import { learnedFactor, receiptBasis, receiptProblem } from './learning'
import type { Receipt } from './types'

const receipt = (total: number, over: Partial<Receipt> = {}): Receipt => ({
  planId: 'p', storeId: 's1', date: '2027-01-02', total, estimated: 1000, known: 0, unpriced: 0, ...over,
})
const factor = (...receipts: Receipt[]) => learnedFactor(receipts).factor

describe('receiptBasis', () => {
  const ingredients = byId([ingredient({ id: 'a' }), ingredient({ id: 'b' }), ingredient({ id: 'c', estimatedPrice: null })])
  const own = { id: '1', ingredientId: 'b', storeId: 's1', cents: 80, packSize: 500, date: '2027-01-01', createdAt: '' }
  const soap = { id: '1', name: 'Seife', packs: 2, cents: 95, department: 'other' } as const

  it('trennt Schätzungen von bekannten Preisen und rechnet ohne gelernten Faktor', () => {
    const bought = { a: 1500, b: 500, 'custom:1': 2 }
    expect(receiptBasis(bought, [soap], ingredients, prices({ ownPrices: [own], factor: 1.3 }))).toEqual({
      estimated: 300, known: 80 + 190, unpriced: 0,
    })
  })
  it('zählt Gekauftes ohne Preis und übergeht nicht Gekauftes', () => {
    expect(receiptBasis({ c: 500 }, [soap], ingredients, prices())).toEqual({ estimated: 0, known: 0, unpriced: 1 })
  })
})

describe('learnedFactor', () => {
  it('bleibt ohne Kassensumme bei der Schätzung', () => {
    expect(learnedFactor([])).toEqual({ factor: 1, receipts: 0 })
  })
  it('nähert sich mit jedem Einkauf an', () => {
    expect(factor(receipt(1200))).toBeCloseTo(1.1)
    expect(factor(receipt(1200), receipt(1200), receipt(1200))).toBeCloseTo(1.15)
    expect(factor(receipt(800))).toBeCloseTo(0.9)
  })
  it('zieht bekannte Kosten vorher ab', () => {
    expect(factor(receipt(1500, { known: 500 }))).toBeCloseTo(1)
  })
  it('begrenzt Ausreißer', () => {
    expect(factor(receipt(9000))).toBeCloseTo(1.2)
    expect(factor(receipt(1))).toBeCloseTo(0.85)
  })
  it('lernt nichts aus unvollständigen oder zu kleinen Einkäufen', () => {
    expect(receiptProblem(receipt(1200, { unpriced: 1 }))).toBe('unpriced')
    expect(receiptProblem(receipt(1200, { estimated: 499 }))).toBe('tooLittle')
    expect(receiptProblem(receipt(400, { known: 500 }))).toBe('tooLittle')
    expect(learnedFactor([receipt(1200, { unpriced: 1 })])).toEqual({ factor: 1, receipts: 0 })
  })
  it('berücksichtigt nur die letzten zehn Einkäufe', () => {
    const old = Array.from({ length: 5 }, () => receipt(1400, { date: '2026-01-01' }))
    const recent = Array.from({ length: 10 }, () => receipt(1000))
    expect(learnedFactor([...old, ...recent])).toEqual({ factor: 1, receipts: 10 })
  })
})
