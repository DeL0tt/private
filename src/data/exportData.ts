import type {
  Chain, Ingredient, IsoDate, ListState, OwnPrice, Plan, Profile, Receipt, Recipe, StockItem, Store,
} from '../domain/types'
import { planUses } from '../domain/planEdit'
import { emptyList } from './loadPlan'
import type { Storage } from './repository'

/** Bei Änderungen am Aufbau erhöhen. Der Import lehnt neuere Dateien ab. */
export const FILE_VERSION = 1

export interface TransferFile {
  app: 'wochenplaner'
  version: typeof FILE_VERSION
  /** Eine Sicherung enthält alles, eine geteilte Datei nichts über den Haushalt. */
  kind: 'backup' | 'share'
  exportedAt: IsoDate
  activePlan: string | null
  profiles: Profile[]
  plans: Plan[]
  lists: ListState[]
  stock: StockItem[]
  recipes: Recipe[]
  ingredients: Ingredient[]
  chains: Chain[]
  stores: Store[]
  prices: OwnPrice[]
  receipts: Receipt[]
}

/** Platzhalter in geteilten Wochen, beim Import gilt der Haushalt des Empfängers. */
export const SHARED_PROFILE = 'shared'

const empty = (exportedAt: IsoDate): TransferFile => ({
  app: 'wochenplaner', version: FILE_VERSION, kind: 'share', exportedAt, activePlan: null,
  profiles: [], plans: [], lists: [], stock: [], recipes: [], ingredients: [], chains: [], stores: [], prices: [], receipts: [],
})

export const exportAll = (storage: Storage, today: IsoDate): Promise<TransferFile> =>
  storage.atomic(async () => ({
    ...empty(today),
    kind: 'backup',
    activePlan: (await storage.settings.get('activePlan'))?.value ?? null,
    profiles: await storage.profiles.list(),
    plans: await storage.plans.list(),
    lists: await storage.listStates.list(),
    stock: await storage.stock.list(),
    recipes: await storage.recipes.list(),
    ingredients: await storage.ingredients.list(),
    chains: await storage.chains.list(),
    stores: await storage.stores.list(),
    prices: await storage.prices.list(),
    receipts: await storage.receipts.list(),
  }))

/** Rezepte samt ihren Zutaten. */
export const exportRecipes = (storage: Storage, ids: readonly string[], today: IsoDate): Promise<TransferFile> =>
  storage.atomic(async () => {
    const recipes = (await storage.recipes.list()).filter((r) => ids.includes(r.id))
    const used = new Set(recipes.flatMap((r) => r.items.map((i) => i.ingredientId)))
    return { ...empty(today), recipes, ingredients: (await storage.ingredients.list()).filter((i) => used.has(i.id)) }
  })

/** Eine Woche mit Liste und Rezepten, aber ohne Haushalt, Allergien, Vorrat und Markt. */
export const exportPlan = (storage: Storage, planId: string, today: IsoDate): Promise<TransferFile> =>
  storage.atomic(async () => {
    const plan = await storage.plans.get(planId)
    if (!plan) throw new Error('Plan fehlt')
    const file = await exportRecipes(storage, plan.batches.map((b) => b.recipeId), today)
    const known = new Set(file.ingredients.map((i) => i.id))
    const extra = (await storage.ingredients.list()).filter((i) => !known.has(i.id) && planUses(plan, i.id))
    const list = (await storage.listStates.get(planId)) ?? emptyList(planId)
    return {
      ...file,
      activePlan: plan.id,
      plans: [{ ...plan, profileId: SHARED_PROFILE, storeId: null }],
      lists: [{ ...list, completed: null }],
      ingredients: [...file.ingredients, ...extra],
    }
  })
