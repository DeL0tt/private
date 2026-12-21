import { checkPlan, type PlanIssue } from '../domain/checks'
import { byId, planDemand } from '../domain/demand'
import { buildShoppingList, type ShoppingList } from '../domain/shopping'
import type { Ingredient, IsoDate, ListState, Plan, Product, Profile, Recipe, Store } from '../domain/types'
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
  list: ShoppingList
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
  today: IsoDate,
  storeId?: string,
): Promise<PlanView | null> => {
  const plan = await storage.plans.get(planId)
  const profile = plan && (await storage.profiles.get(plan.profileId))
  if (!plan || !profile) return null

  const wantedStore = storeId ?? plan.storeId ?? profile.homeStoreId
  const [recipeList, ingredientList, productList, choices, stockItems, savedState, reportedPrices] =
    await Promise.all([
      storage.recipes.list(),
      storage.ingredients.list(),
      storage.products.list(),
      storage.productChoices.listByProfile(profile.id),
      storage.stock.listByProfile(profile.id),
      storage.listStates.get(plan.id),
      storage.external.prices.list(),
    ])
  const store = (wantedStore && (await storage.stores.get(wantedStore))) || null
  const ownPrices = store ? await storage.prices.listByStore(store.id) : []

  const recipes = byId(recipeList)
  const ingredients = byId(ingredientList)
  const products = byId(productList)
  const chosen = new Map<string, Product>()
  for (const choice of choices) {
    const product = products.get(choice.productId)
    if (product && choice.storeId === store?.id) chosen.set(choice.ingredientId, product)
  }

  const state = savedState ?? emptyList(plan.id)
  const demand = planDemand(plan, recipes, ingredients)
  const stock = new Map(
    state.completed
      ? Object.entries(state.completed.stockBefore)
      : stockItems.map((s) => [s.ingredientId, s.amount]),
  )

  return {
    plan,
    profile,
    store,
    recipes,
    ingredients,
    demand,
    stock,
    state,
    issues: checkPlan(plan, profile, recipes, ingredients),
    list: buildShoppingList({
      demand,
      ingredients,
      stock,
      products: chosen,
      customItems: state.customItems,
      budget: plan.budget,
      prices: { store, ownPrices, reportedPrices, today, shoppingDate: plan.shoppingDate },
    }),
  }
}
