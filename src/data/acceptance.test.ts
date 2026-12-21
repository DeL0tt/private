import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { slotKey, slotsInRange } from '../domain/dates'
import type { CookBatch, Plan, Profile } from '../domain/types'
import { ALLERGENS, DEPARTMENTS, MEALS } from '../domain/types'
import { builtInChains, demo, swapOptions } from '../seed'
import { activePlan, completeShopping, saveCopy } from './actions'
import { createDexieStorage } from './dexieStorage'
import { loadPlan } from './loadPlan'
import type { Storage } from './repository'
import { seedDemo } from './seed'

const today = '2027-01-02'
let storage: Storage
let run = 0

const load = async (planId = 'demo-plan', storeId?: string) => {
  const view = await loadPlan(storage, planId, storeId)
  if (!view) throw new Error('Plan fehlt')
  return view
}

beforeEach(async () => {
  storage = createDexieStorage(`test-${++run}`)
  await seedDemo(storage, demo)
})

describe('Beispielwoche', () => {
  it('kostet ohne Vorrat 31,81 € und lässt 3,19 € übrig', async () => {
    const { list, issues } = await load()
    expect(list.totals).toEqual({ total: 3181, remaining: 319, unpriced: 0 })
    expect(issues).toEqual([])
    expect(Object.fromEntries(list.lines.map((l) => [l.ingredient.id, l.packs]))).toEqual({
      skyr: 3, haferflocken: 1, eier: 1, haehnchenbrust: 1, 'tk-gemuese': 2, kidneybohnen: 2, reis: 1, vollkornbrot: 1,
      aufschnitt: 1, kraeuterfrischkaese: 1, aepfel: 1, bananen: 1, moehren: 1, gurke: 1, paprika: 1,
    })
  })

  it('überträgt 550 g Reis und 250 g Haferflocken, danach kostet derselbe Plan 29,43 €', async () => {
    const { profile, plan } = await load()
    await completeShopping(storage, plan.id, today, true)
    expect(await storage.stock.listByProfile(profile.id)).toEqual([
      { profileId: profile.id, ingredientId: 'haferflocken', amount: 250 },
      { profileId: profile.id, ingredientId: 'reis', amount: 550 },
    ])
    expect((await load()).list.totals.total).toBe(3181)
    await saveCopy(storage, plan, { startDate: '2027-01-10', name: 'Folgewoche', isTemplate: false })
    expect((await load((await activePlan(storage))?.id)).list.totals.total).toBe(2943)
  })

  it('kostet mit eigenem Skyr-Preis 32,71 €, aber nur in dieser Filiale', async () => {
    await storage.stores.put({ id: 'andere', chainId: 'edeka', name: 'Andere Filiale' })
    await storage.prices.add({
      id: 'skyr-1', ingredientId: 'skyr', packSize: 500, storeId: 'demo-store', cents: 179, date: today, createdAt: `${today}T10:00:00Z`,
    })
    expect((await load()).list.totals).toMatchObject({ total: 3271, remaining: 229 })
    expect((await load('demo-plan', 'andere')).list.totals.total).toBe(3181)
  })

  it('verweist nur auf vorhandene Einträge und gültige Werte', () => {
    const ids = new Set(demo.ingredients.map((i) => i.id))
    const items = [...demo.recipes.flatMap((r) => r.items), ...demo.plan.snacks]
    expect(items.every((i) => ids.has(i.ingredientId))).toBe(true)
    expect(demo.ingredients.every((i) => DEPARTMENTS.includes(i.department))).toBe(true)
    expect(demo.ingredients.flatMap((i) => i.allergens ?? []).every((a) => ALLERGENS.includes(a))).toBe(true)
    const slots = slotsInRange(demo.plan.start, demo.plan.end, demo.plan.meals).map(slotKey)
    expect(Object.keys(demo.plan.slots).sort()).toEqual(slots.sort())
    expect(builtInChains).toHaveLength(9)
    expect(swapOptions.every((s) => ids.has(s.from) && ids.has(s.to) && s.factor > 0)).toBe(true)
  })

  it('liefert zu jeder zu kaufenden Zutat genau einen Schätzpreis in ganzen Cent', () => {
    expect(new Set(demo.ingredients.map((i) => i.id)).size).toBe(demo.ingredients.length)
    expect(new Set(demo.ingredients.map((i) => i.name)).size).toBe(demo.ingredients.length)
    for (const { name, alwaysAvailable, estimatedPrice, packSize } of demo.ingredients) {
      expect(packSize, name).toBeGreaterThan(0)
      if (alwaysAvailable) expect(estimatedPrice, name).toBeNull()
      else expect(Number.isInteger(estimatedPrice) && Number(estimatedPrice) > 0, name).toBe(true)
    }
  })
})

describe('Zweites Profil: 2 Personen, 60 €, Montag bis Sonntag, vegetarisch', () => {
  const profile: Profile = {
    id: 'wg', name: 'WG', persons: 2, budget: 6000, diet: 'vegetarian', allergies: [], dislikes: ['Gurke'], equipment: ['stove'], homeStoreId: null,
  }
  const start = { date: '2027-01-11', meal: 'breakfast' } as const
  const end = { date: '2027-01-17', meal: 'dinner' } as const
  const breakfasts: CookBatch[] = slotsInRange(start, end, ['breakfast']).map((cookedAt) => ({
    id: slotKey(cookedAt), recipeId: 'skyr-haferflocken', cookedAt, portions: profile.persons, swaps: [],
  }))
  const rice: CookBatch = {
    id: 'reis', recipeId: 'reispfanne', cookedAt: { date: '2027-01-11', meal: 'dinner' }, portions: 6, swaps: [],
  }
  const plan: Plan = {
    id: 'wg-plan', profileId: 'wg', name: 'WG', start, end, meals: [...MEALS], shoppingDate: '2027-01-10', budget: profile.budget,
    storeId: null, snacks: [], isTemplate: false, batches: [...breakfasts, rice],
    slots: {
      ...Object.fromEntries(breakfasts.map((b) => [b.id, { kind: 'batch', batchId: b.id, portions: 2 }])),
      '2027-01-11:dinner': { kind: 'batch', batchId: 'reis', portions: 2 },
      '2027-01-12:lunch': { kind: 'batch', batchId: 'reis', portions: 2 },
      '2027-01-13:lunch': { kind: 'batch', batchId: 'reis', portions: 2 },
    },
  }

  beforeEach(async () => {
    await storage.profiles.put(profile)
    await storage.plans.put(plan)
  })

  it('rechnet mit eigenen Einstellungen, ohne das erste Profil zu berühren', async () => {
    await storage.stock.replace('demo-profile', new Map([['skyr', 5000]]))
    const { list, issues } = await load('wg-plan')
    expect(slotsInRange(start, end, plan.meals)).toHaveLength(21)
    expect(list.totals).toMatchObject({ total: 3367, remaining: 2633 })
    expect(issues).toEqual([])
  })

  it('weist auf Fleisch und Abneigungen hin', async () => {
    const extra = (id: string, recipeId: string): CookBatch => ({ id, recipeId, cookedAt: end, portions: 2, swaps: [] })
    await storage.plans.put({ ...plan, batches: [extra('1', 'haehnchencurry'), extra('2', 'brot-rohkost')], slots: {} })
    const food = (await load('wg-plan')).issues.flatMap((i) => (i.kind === 'food' ? [`${i.issue.kind}:${i.issue.ingredientId}`] : []))
    expect(food).toEqual(['diet:haehnchenbrust', 'diet:aufschnitt', 'dislike:gurke'])
  })
})

describe('Datenschicht', () => {
  it('überschreibt beim erneuten Laden der Beispielwoche nichts', async () => {
    await storage.profiles.put({ ...demo.profile, budget: 4000 })
    await seedDemo(storage, demo)
    expect((await storage.profiles.get('demo-profile'))?.budget).toBe(4000)
  })
  it('bewahrt alte Preise als Verlauf', async () => {
    const price = { id: '1', ingredientId: 'skyr', packSize: 500, storeId: 'demo-store', cents: 179, date: today, createdAt: '' }
    await storage.prices.add(price)
    await expect(storage.prices.add({ ...price, cents: 1 })).rejects.toThrow()
    await storage.prices.add({ ...price, id: '2', cents: 189 })
    expect(await storage.prices.listByStore('demo-store')).toHaveLength(2)
  })
  it('macht abgebrochene Änderungen rückgängig und löscht vollständig', async () => {
    await expect(
      storage.atomic(async () => {
        await storage.plans.remove('demo-plan')
        throw new Error('Abbruch')
      }),
    ).rejects.toThrow('Abbruch')
    expect(await storage.plans.get('demo-plan')).toBeDefined()
    await storage.clear()
    expect(await storage.profiles.list()).toEqual([])
  })
})
