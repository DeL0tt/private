import { describe, expect, it } from 'vitest'
import { checkItems, checkPlan, matchesDislike } from './checks'
import { byId } from './demand'
import { ingredient } from './fixtures'
import type { Plan, SlotEntry } from './types'

const profile = { dislikes: [], allergies: [], diet: 'all', equipment: [] } as const
const none = { ...profile, dislikes: [], allergies: [], equipment: [] }

describe('matchesDislike', () => {
  it.each([
    ['Kirschtomaten', 'Tomaten', true],
    ['Passierte Tomaten', 'tomate', true],
    ['Eier', 'Ei', true],
    ['Reis', 'Ei', false],
    ['Skyr', 'Magerquark', false],
    ['Skyr', '  ', false],
  ])('%s bei Abneigung "%s": %s', (name, dislike, expected) => {
    expect(matchesDislike(name, dislike)).toBe(expected)
  })
})

describe('checkItems', () => {
  const ingredients = byId([
    ingredient({ id: 'milch', name: 'Milch', origin: 'animalProduct', allergens: ['milk'] }),
    ingredient({ id: 'wurst', name: 'Wurst', origin: 'meat', allergens: null }),
  ])
  const items = [{ ingredientId: 'milch', amount: 1 }, { ingredientId: 'wurst', amount: null }]

  it('meldet Allergene und auch fehlende Angaben', () => {
    expect(checkItems(items, { ...none, allergies: ['milk'] }, ingredients)).toEqual([
      { kind: 'allergy', ingredientId: 'milch', allergen: 'milk' },
      { kind: 'allergensUnknown', ingredientId: 'wurst' },
    ])
  })
  it('meldet Verstöße gegen die Ernährungsweise', () => {
    const kinds = (diet: 'vegetarian' | 'vegan') =>
      checkItems(items, { ...none, diet }, ingredients).map((i) => i.ingredientId)
    expect(kinds('vegetarian')).toEqual(['wurst'])
    expect(kinds('vegan')).toEqual(['milch', 'wurst'])
  })
})

describe('checkPlan', () => {
  const eat = (batchId = 'b'): SlotEntry => ({ kind: 'batch', batchId, portions: 1 })
  const plan = (slots: Plan['slots'], portions = 3): Plan => ({
    id: 'p', profileId: 'x', name: '', start: { date: '2027-01-03', meal: 'dinner' }, end: { date: '2027-01-08', meal: 'dinner' },
    meals: ['lunch', 'dinner'], shoppingDate: '2027-01-02', budget: 0, storeId: null, snacks: [], isTemplate: false, slots,
    batches: [{ id: 'b', recipeId: 'r', cookedAt: { date: '2027-01-03', meal: 'dinner' }, portions, swaps: [] }],
  })
  const recipes = byId([{ id: 'r', name: '', portions: 1, items: [], steps: [] }])
  const check = (p: Plan, r = recipes) => checkPlan(p, none, r, new Map())

  it('erlaubt Reste bis zwei Tage und meldet ältere', () => {
    expect(check(plan({ '2027-01-05:dinner': eat() }))).toEqual([])
    expect(check(plan({ '2027-01-06:lunch': eat() }))).toEqual([
      { kind: 'leftoverTooOld', slot: '2027-01-06:lunch', batchId: 'b', days: 3 },
    ])
  })
  it('meldet Essen vor dem Kochen, zu viele Portionen und fehlende Bezüge', () => {
    expect(check(plan({ '2027-01-03:lunch': eat() }))[0]?.kind).toBe('eatenBeforeCooked')
    expect(check(plan({ '2027-01-03:dinner': eat(), '2027-01-04:lunch': eat() }, 1))).toEqual([
      { kind: 'tooManyPortions', batchId: 'b', cooked: 1, assigned: 2 },
    ])
    expect(check(plan({ '2027-01-04:lunch': eat('weg') }))[0]?.kind).toBe('missingBatch')
    expect(check(plan({}), new Map())[0]?.kind).toBe('missingRecipe')
  })
})
