import { checkPlan, type PlanIssue } from '../domain/checks'
import { byId, planDemand } from '../domain/demand'
import { learnedFactor } from '../domain/learning'
import { buildShoppingList, type ShoppingInput, type ShoppingList } from '../domain/shopping'
import type { Ingredient, ListState, Plan, Profile, Receipt, Recipe, Store } from '../domain/types'
import type { Storage } from './repository'

export interface PlanView {
  plan: Plan
  profile: Profile
  store: Store | null
  recipes: Map<string, Recipe>
  ingredients: Map<string, Ingredient>
  demand: Map<string, number>
  /** Vorrat, mit dem diese Liste rechnet. */
  stock: Map<string, number>
  state: ListState
  /** Eingaben der Liste, um Änderungen am Plan durchzurechnen. */
  input: ShoppingInput
  list: ShoppingList
  receipt: Receipt | null
  issues: PlanIssue[]
}

export const emptyList = (planId: string): ListState => ({
  planId,
  bought: {},
  customItems: [],
  completed: null,
})

/** Lädt alles zu einem Plan und rechnet die Einkaufsliste für einen Markt aus. */
export const loadPlan = async (
  storage: Storage,
  planId: string,
  storeId?: string,
): Promise<PlanView | null> => {
  const plan = await storage.plans.get(planId)
  const profile = plan && (await storage.profiles.get(plan.profileId))
  if (!plan || !profile) return null

  const wantedStore = storeId ?? plan.storeId ?? profile.homeStoreId
  const [recipeList, ingredientList, stockItems, savedState, receipt] = await Promise.all([
    storage.recipes.list(),
    storage.ingredients.list(),
    storage.stock.listByProfile(profile.id),
    storage.listStates.get(plan.id),
    storage.receipts.get(plan.id),
  ])
  const store = (wantedStore && (await storage.stores.get(wantedStore))) || null
  const ownPrices = store ? await storage.prices.listByStore(store.id) : []
  const { factor } = learnedFactor(store ? await storage.receipts.listByStore(store.id) : [])

  const recipes = byId(recipeList)
  const ingredients = byId(ingredientList)
  const state = savedState ?? emptyList(plan.id)
  const demand = planDemand(plan, recipes, ingredients)
  const stock = new Map(
    state.completed
      ? Object.entries(state.completed.stockBefore)
      : stockItems.map((s) => [s.ingredientId, s.amount]),
  )

  const input: ShoppingInput = {
    demand,
    ingredients,
    stock,
    customItems: state.customItems,
    budget: plan.budget,
    prices: { storeId: store?.id ?? null, ownPrices, factor },
  }

  return {
    plan,
    profile,
    store,
    recipes,
    ingredients,
    demand,
    stock,
    state,
    receipt: receipt ?? null,
    issues: checkPlan(plan, profile, recipes, ingredients),
    input,
    list: buildShoppingList(input),
  }
}
