import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { cookInSlot, swapInWeek } from '../domain/planEdit'
import type { Profile } from '../domain/types'
import { suggestSwaps } from '../domain/suggest'
import { builtInIngredients, builtInRecipes, demo, swapOptions } from '../seed'
import {
  activePlan, completeShopping, createPlan, forgetReceipts, removeProfile, removeStore, reopenShopping, saveReceipt, saveStore, updateList, ingredientUsedIn, newId, removeIngredient, removeRecipe, saveCopy, setUp, openProfile, activeProfile, swapEverywhere, updatePlan,
} from './actions'
import { createDexieStorage } from './dexieStorage'
import { loadPlan } from './loadPlan'
import type { Storage } from './repository'
import { ensureStarter, seedDemo } from './seed'

const starter = { ingredients: builtInIngredients, recipes: builtInRecipes }
let storage: Storage
beforeEach(() => {
  storage = createDexieStorage(`actions-${newId()}`)
})
const total = async (id: string) => (await loadPlan(storage, id))?.list.totals.total
const household = (over: Partial<Profile> = {}): Profile => ({
  id: 'haushalt', name: 'Haushalt', persons: 2, budget: 5000, diet: 'all', allergies: [], dislikes: [], equipment: ['stove'], homeStoreId: null, ...over,
})
const { start, end, meals, shoppingDate } = demo.plan
const values = { name: 'Meine', start, end, meals, shoppingDate, budget: 5000 }

describe('Wochen', () => {
  it('kopiert die Beispielwoche mit gleichen Kosten, auch über eine Vorlage', async () => {
    await seedDemo(storage, demo)
    await saveCopy(storage, demo.plan, { startDate: demo.plan.start.date, name: 'Vorlage', isTemplate: true })
    expect((await activePlan(storage))?.id).toBe('demo-plan')
    const template = (await storage.plans.list()).find((p) => p.isTemplate)
    if (!template) throw new Error('Vorlage fehlt')
    await saveCopy(storage, template, { startDate: '2027-01-10', name: 'KW 2', isTemplate: false })
    const copy = await activePlan(storage)
    expect(copy).toMatchObject({ name: 'KW 2', isTemplate: false, shoppingDate: '2027-01-09' })
    expect(await total(copy?.id ?? '')).toBe(3181)
  })
  it('legt ohne Beispielwoche eine eigene Woche samt Profil an', async () => {
    await ensureStarter(storage, starter)
    await setUp(storage, { profile: household(), plan: values, newStore: null })
    await createPlan(storage, values)
    expect(await storage.profiles.list()).toHaveLength(1)
    expect(await activePlan(storage)).toMatchObject({ name: 'Meine', slots: {}, budget: 5000 })
  })
  it('verliert bei gleichzeitigen Änderungen nichts', async () => {
    await seedDemo(storage, { ...demo, plan: { ...demo.plan, batches: [], slots: {} } })
    await Promise.all(
      (['04', '05', '06'] as const).map((day) =>
        updatePlan(storage, 'demo-plan', (p) => cookInSlot(p, { date: `2027-01-${day}`, meal: 'lunch' }, 'reispfanne', 1, day)),
      ),
    )
    expect((await storage.plans.get('demo-plan'))?.batches).toHaveLength(3)
  })
})

describe('Rezepte und Zutaten', () => {
  beforeEach(() => seedDemo(storage, demo))

  it('löscht nur Unbenutztes', async () => {
    expect(await removeRecipe(storage, 'reispfanne')).toBe(false)
    expect(await removeIngredient(storage, 'reis')).toBe(false)
    expect(await removeIngredient(storage, 'tofu')).toBe(true)
  })
  it('bringt gelöschte mitgelieferte Zutaten nicht zurück', async () => {
    await ensureStarter(storage, starter)
    await removeIngredient(storage, 'tofu')
    await ensureStarter(storage, starter)
    expect(await storage.ingredients.get('tofu')).toBeUndefined()
  })
  it('tauscht überall und rechnet danach mit der neuen Zutat', async () => {
    await swapEverywhere(storage, { from: 'haehnchenbrust', to: 'tofu', factor: 2 / 3 })
    expect(await ingredientUsedIn(storage, 'haehnchenbrust')).toEqual([])
    // 5,99 € Hähnchen weg, 400 g Tofu für 1,99 € dazu
    expect(await total('demo-plan')).toBe(3181 - 599 + 199)
  })
})

describe('Mitgelieferte Rezepte', () => {
  it('ergänzt fehlende Schritte, aber keine eigenen Änderungen', async () => {
    const [skyr, curry] = builtInRecipes
    if (!skyr || !curry) throw new Error('Rezepte fehlen')
    await storage.recipes.put({ ...skyr, steps: [] })
    await storage.recipes.put({ ...curry, name: 'Mein Curry', steps: ['Kochen'] })
    await ensureStarter(storage, starter)
    expect((await storage.recipes.get(skyr.id))?.steps).toEqual(skyr.steps)
    expect(await storage.recipes.get(curry.id)).toMatchObject({ name: 'Mein Curry', steps: ['Kochen'] })
    expect(await storage.recipes.list()).toHaveLength(builtInRecipes.length)
    expect(builtInRecipes.every((r) => r.steps.length > 0)).toBe(true)
  })
})

describe('Einkauf', () => {
  const today = '2027-01-02'
  beforeEach(() => seedDemo(storage, demo))
  const stock = async () =>
    Object.fromEntries((await storage.stock.listByProfile('demo-profile')).map((s) => [s.ingredientId, s.amount]))

  it('übernimmt nur Abgehaktes und lässt sich wieder öffnen', async () => {
    await updateList(storage, 'demo-plan', (s) => ({ ...s, bought: { reis: 1000 } }))
    await completeShopping(storage, 'demo-plan', today, false)
    await completeShopping(storage, 'demo-plan', today, true)
    expect(await stock()).toEqual({ reis: 550 })
    expect(await removeIngredient(storage, 'reis')).toBe(false)
    await reopenShopping(storage, 'demo-plan')
    expect(await stock()).toEqual({})
    expect((await storage.listStates.get('demo-plan'))?.bought).toEqual({ reis: 1000 })
    expect(await total('demo-plan')).toBe(3181)
  })
  it('macht den ersten Markt zum Stammmarkt und löst beim Löschen alle Verweise', async () => {
    await removeStore(storage, 'demo-store')
    expect((await storage.plans.get('demo-plan'))?.storeId).toBeNull()
    expect((await storage.profiles.get('demo-profile'))?.homeStoreId).toBeNull()
    const chain = { id: 'hof', name: 'Hofladen Meyer' }
    await saveStore(storage, { id: 'h', chainId: 'hof', name: '' }, chain)
    expect((await storage.profiles.get('demo-profile'))?.homeStoreId).toBe('h')
    expect(await storage.chains.list()).toHaveLength(1)
    await removeStore(storage, 'h')
    expect(await storage.chains.list()).toEqual([])
  })
})

describe('Lernen aus der Kassensumme', () => {
  const today = '2027-01-02'
  beforeEach(() => seedDemo(storage, demo))
  const next = async () => {
    await saveCopy(storage, demo.plan, { startDate: '2027-01-10', name: 'Folgewoche', isTemplate: false })
    return (await activePlan(storage))?.id ?? ''
  }

  it('passt die nächste Woche an, aber nur im selben Markt', async () => {
    const id = await next()
    await storage.stores.put({ id: 'andere', chainId: 'edeka', name: 'Andere' })
    // 20 % teurer als geschätzt, davon zählt beim ersten Mal die Hälfte
    await completeShopping(storage, 'demo-plan', today, true, 3817)
    await storage.stock.replace('demo-profile', new Map())
    const view = await loadPlan(storage, id)
    expect(view?.input.prices.factor).toBeCloseTo(1.1, 3)
    expect(Math.abs((view?.list.totals.total ?? 0) - 3499)).toBeLessThan(15)
    expect((await loadPlan(storage, id, 'andere'))?.list.totals.total).toBe(3181)
    await forgetReceipts(storage, 'demo-store')
    expect(await total(id)).toBe(3181)
  })
  it('lässt sich nachtragen, ändern und entfernen', async () => {
    await saveReceipt(storage, 'demo-plan', 3000)
    expect(await storage.receipts.list()).toEqual([])
    await completeShopping(storage, 'demo-plan', today, true)
    await saveReceipt(storage, 'demo-plan', 3817)
    await saveReceipt(storage, 'demo-plan', 3181)
    expect(await storage.receipts.list()).toMatchObject([{ total: 3181, estimated: 3181, known: 0, date: today }])
    await saveReceipt(storage, 'demo-plan', null)
    expect(await storage.receipts.list()).toEqual([])
  })
})

describe('Tauschvorschläge', () => {
  beforeEach(() => seedDemo(storage, demo))
  const suggest = async () => {
    const view = await loadPlan(storage, 'demo-plan')
    if (!view) throw new Error('Plan fehlt')
    return { view, found: suggestSwaps(swapOptions, { ...view, bought: view.state.bought }) }
  }

  it('sparen genau das, was sie versprechen', async () => {
    const { view, found } = await suggest()
    expect(found.length).toBeGreaterThan(0)
    for (const { swap, saving } of found) {
      await storage.plans.put(swapInWeek(view.plan, view.recipes, swap))
      expect(await total('demo-plan')).toBe(3181 - saving)
    }
  })
  it('beachten Abneigungen, Allergien und schon Gekauftes', async () => {
    expect((await suggest()).found.map((s) => s.swap.to)).not.toContain('magerquark')
    await storage.profiles.put({ ...demo.profile, dislikes: ['Linsen'], allergies: ['soy'] })
    await updateList(storage, 'demo-plan', (s) => ({ ...s, bought: { paprika: 500 } }))
    const swaps = (await suggest()).found.map((s) => s.swap)
    expect(swaps.map((s) => s.to)).not.toContain('tofu')
    expect(swaps.map((s) => s.to)).not.toContain('rote-linsen')
    expect(swaps.map((s) => s.from)).not.toContain('paprika')
  })
})

describe('Haushalte', () => {
  const store = { store: { id: 'm', chainId: 'penny', name: 'Bahnhof' }, ownChain: null }
  beforeEach(() => seedDemo(storage, demo))

  it('trennt nach der Beispielwoche die eigenen Einstellungen', async () => {
    await setUp(storage, { profile: household(), plan: values, newStore: store })
    expect(await activeProfile(storage)).toMatchObject({ id: 'haushalt', homeStoreId: 'm', dislikes: [] })
    expect(await activePlan(storage)).toMatchObject({ profileId: 'haushalt', storeId: 'm' })
    expect(await storage.profiles.get('demo-profile')).toEqual(demo.profile)
    await openProfile(storage, 'demo-profile')
    expect((await activePlan(storage))?.id).toBe('demo-plan')
  })
  it('löscht nur die Daten des einen Haushalts', async () => {
    await setUp(storage, { profile: household(), plan: values, newStore: null })
    await storage.stock.replace('haushalt', new Map([['reis', 100]]))
    await storage.stock.replace('demo-profile', new Map([['reis', 200]]))
    await removeProfile(storage, 'haushalt')
    expect(await storage.stock.list()).toMatchObject([{ profileId: 'demo-profile' }])
    expect((await activePlan(storage))?.id).toBe('demo-plan')
    await removeProfile(storage, 'demo-profile')
    expect(await activePlan(storage)).toBeNull()
  })
  it('weist auf fehlende Geräte hin', async () => {
    await storage.profiles.put({ ...demo.profile, equipment: ['oven'] })
    const found = (await loadPlan(storage, 'demo-plan'))?.issues.filter((i) => i.kind === 'equipment')
    expect(found).toEqual([
      { kind: 'equipment', batchId: 'curry', equipment: 'stove' },
      { kind: 'equipment', batchId: 'reispfanne', equipment: 'stove' },
    ])
  })
  it('ergänzt Geräte bei Rezepten älterer Fassungen und holt Gelöschtes nicht zurück', async () => {
    const { needs, ...old } = builtInRecipes.find((r) => r.id === 'reispfanne') ?? { needs: [] }
    await storage.recipes.put(old as (typeof builtInRecipes)[number])
    await storage.recipes.remove('linsen-dal')
    await storage.settings.put({ id: 'recipes', value: '1' })
    await ensureStarter(storage, starter)
    expect((await storage.recipes.get('reispfanne'))?.needs).toEqual(needs)
    expect(await storage.recipes.get('linsen-dal')).toBeUndefined()
  })
})
