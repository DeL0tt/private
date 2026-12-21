import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { cookInSlot } from '../domain/planEdit'
import { builtInIngredients, builtInRecipes, demo } from '../seed'
import {
  activePlan, completeShopping, createPlan, removeStore, reopenShopping, saveStore, updateList, ingredientUsedIn, newId, removeIngredient, removeRecipe, saveCopy, swapEverywhere, updatePlan,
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
const total = async (id: string) => (await loadPlan(storage, id, '2027-01-02'))?.list.totals.total
const household = { name: 'Haushalt', persons: 2, budget: 5000, diet: 'all', allergies: [], dislikes: [], equipment: [], homeStoreId: null } as const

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
    const { start, end, meals, shoppingDate } = demo.plan
    const values = { name: 'Meine', start, end, meals, shoppingDate, budget: 5000 }
    await createPlan(storage, values, { ...household, allergies: [], dislikes: [], equipment: [] })
    await createPlan(storage, values, { ...household, allergies: [], dislikes: [], equipment: [] })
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
    const chain = { id: 'hof', name: 'Hofladen Meyer', ownBrands: [], aliases: [] }
    await saveStore(storage, { id: 'h', chainId: 'hof', name: '' }, chain)
    expect((await storage.profiles.get('demo-profile'))?.homeStoreId).toBe('h')
    expect(await storage.chains.list()).toHaveLength(1)
    await removeStore(storage, 'h')
    expect(await storage.chains.list()).toEqual([])
  })
})
