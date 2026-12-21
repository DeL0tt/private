import { describe, expect, it } from 'vitest'
import { budgetStatus } from './budget'
import {
  assignedPortions, changePeriod, checkPeriod, clearSlot, cookInSlot, copyPlan, eatBatchInSlot, leftoversFor,
  lostByPeriod, planUses, setCookedPortions, setEntry, swapInBatch, swapInPlan, swapInRecipe,
} from './planEdit'
import type { Plan, SlotRef } from './types'

const slot = (day: number, meal: SlotRef['meal'] = 'dinner'): SlotRef => ({ date: `2027-01-0${day}`, meal })
const empty: Plan = {
  id: 'p', profileId: 'x', name: 'Woche', start: slot(3), end: slot(8, 'breakfast'), meals: ['breakfast', 'lunch', 'dinner'],
  shoppingDate: '2027-01-02', budget: 3500, storeId: null, batches: [], slots: {}, snacks: [], isTemplate: false,
}
const curry = eatBatchInSlot(
  eatBatchInSlot(cookInSlot(empty, slot(3), 'curry', 1, 'c'), slot(4, 'lunch'), 'c', 1),
  slot(5, 'lunch'), 'c', 1,
)
const cooked = (plan: Plan) => plan.batches.find((b) => b.id === 'c')

describe('Vorkochen', () => {
  it('lässt die gekochte Menge mit den verteilten Portionen wachsen', () => {
    expect(cooked(curry)?.portions).toBe(3)
    expect(cooked(eatBatchInSlot(curry, slot(4, 'lunch'), 'c', 2))?.portions).toBe(4)
  })
  it('kocht auf Wunsch mehr, aber nie weniger als verplant', () => {
    expect(cooked(setCookedPortions(curry, 'c', 5))?.portions).toBe(5)
    expect(cooked(setCookedPortions(curry, 'c', 1))?.portions).toBe(3)
    expect(cooked(clearSlot(setCookedPortions(curry, 'c', 5), slot(5, 'lunch')))?.portions).toBe(4)
  })
  it('verlegt das Kochen, wenn das Kochfeld geleert wird, und räumt zuletzt auf', () => {
    const moved = clearSlot(curry, slot(3))
    expect(cooked(moved)).toMatchObject({ portions: 2, cookedAt: slot(4, 'lunch') })
    const none = [slot(4, 'lunch'), slot(5, 'lunch')].reduce(clearSlot, moved)
    expect(none).toMatchObject({ batches: [], slots: {} })
  })
  it('ersetzt ein belegtes Feld, ohne Portionen doppelt zu zählen', () => {
    const out = setEntry(curry, slot(4, 'lunch'), { kind: 'out' })
    expect(assignedPortions(out, 'c')).toBe(2)
    expect(cooked(out)?.portions).toBe(2)
  })
  it('bietet Reste nur nach dem Kochen und höchstens zwei Tage lang an', () => {
    const offered = (s: SlotRef) => leftoversFor(curry, s).length
    expect([slot(3, 'lunch'), slot(3), slot(4), slot(5), slot(6, 'breakfast')].map(offered)).toEqual([0, 0, 1, 1, 0])
  })
})

describe('Tauschen', () => {
  const swap = { from: 'huhn', to: 'tofu', factor: 0.5 }
  it('gilt für einen Kochvorgang und lässt sich zurücknehmen', () => {
    const swapped = swapInBatch(curry, 'c', swap)
    expect(cooked(swapped)?.swaps).toEqual([swap])
    expect(cooked(swapInBatch(swapped, 'c', { from: 'huhn', to: 'huhn', factor: 1 }))?.swaps).toEqual([])
  })
  it('gilt überall und fasst doppelte Zutaten zusammen', () => {
    const recipe = { id: 'r', name: '', portions: 1, steps: [], items: [{ ingredientId: 'huhn', amount: 200 }, { ingredientId: 'tofu', amount: 50 }] }
    expect(swapInRecipe(recipe, swap).items).toEqual([{ ingredientId: 'tofu', amount: 150 }])
    const plan = {
      ...swapInBatch(curry, 'c', { from: 'reis', to: 'huhn', factor: 2 }),
      snacks: [{ ingredientId: 'huhn', amount: 100 }],
    }
    expect(planUses(plan, 'huhn')).toBe(true)
    const result = swapInPlan(plan, swap)
    expect(result.snacks).toEqual([{ ingredientId: 'tofu', amount: 50 }])
    expect(cooked(result)?.swaps).toEqual([{ from: 'reis', to: 'tofu', factor: 1 }])
    expect(planUses(result, 'huhn')).toBe(false)
  })
})

describe('Zeitraum und Kopie', () => {
  it('erkennt ungültige Zeiträume', () => {
    const check = (start: SlotRef, end: SlotRef, meals = empty.meals) => checkPeriod({ start, end, meals })
    expect(check(slot(3), slot(8))).toBeNull()
    expect(check(slot(3), slot(3, 'lunch'))).toBe('order')
    expect(check({ date: '', meal: 'lunch' }, slot(3))).toBe('invalid')
    expect(check({ date: '0002-01-01', meal: 'lunch' }, slot(3))).toBe('tooLong')
    expect(check(slot(3), slot(3), ['lunch'])).toBe('noMeals')
  })
  it('entfernt Mahlzeiten außerhalb des neuen Zeitraums', () => {
    const period = { start: slot(4, 'breakfast'), end: slot(8), meals: empty.meals }
    expect(lostByPeriod(curry, period)).toBe(1)
    expect(cooked(changePeriod(curry, period))).toMatchObject({ portions: 2, cookedAt: slot(4, 'lunch') })
  })
  it('verschiebt alle Tage und löst die Kopie vom Original', () => {
    let n = 0
    const copy = copyPlan(curry, { startDate: '2027-01-10', name: 'Neu', isTemplate: false, newId: () => `n${++n}` })
    expect(copy).toMatchObject({ name: 'Neu', shoppingDate: '2027-01-09', end: { date: '2027-01-15', meal: 'breakfast' } })
    expect(Object.keys(copy.slots)).toEqual(['2027-01-10:dinner', '2027-01-11:lunch', '2027-01-12:lunch'])
    expect(copy.batches[0]?.id).not.toBe('c')
    expect(assignedPortions(copy, copy.batches[0]?.id ?? '')).toBe(3)
  })
})

describe('budgetStatus', () => {
  it.each([
    [0, 3500, 'ok', 0, 0],
    [3149, 3500, 'ok', 31, 0],
    [3150, 3500, 'tight', 32, 0],
    [3181, 3500, 'tight', 32, 0],
    [3500, 3500, 'tight', 35, 0],
    [3520, 3500, 'over', 35, 0],
    [3900, 3500, 'over', 39, 4],
    [100, 0, 'over', 1, 1],
  ])('%d von %d Cent: %s', (total, budget, level, euros, overEuros) => {
    expect(budgetStatus(total, budget)).toMatchObject({ level, euros, overEuros })
  })
  it('füllt den Ring höchstens ganz', () => {
    expect([budgetStatus(0, 0).fill, budgetStatus(1750, 3500).fill, budgetStatus(9000, 3500).fill]).toEqual([0, 0.5, 1])
  })
})
