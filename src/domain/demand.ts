import type { CookBatch, Ingredient, Plan, Recipe, RecipeItem, Swap } from './types'

export type ById<T> = ReadonlyMap<string, T>

export const byId = <T extends { id: string }>(items: readonly T[]): Map<string, T> =>
  new Map(items.map((item) => [item.id, item]))

/** Rechnet Mengen auf eine andere Portionszahl um. */
export const scaleItems = (
  items: readonly RecipeItem[],
  fromPortions: number,
  toPortions: number,
): RecipeItem[] => {
  if (fromPortions <= 0) throw new RangeError('Ein Rezept braucht mindestens eine Portion')
  return items.map((item) => ({
    ...item,
    amount: item.amount === null ? null : (item.amount * toPortions) / fromPortions,
  }))
}

export const applySwaps = (items: readonly RecipeItem[], swaps: readonly Swap[]): RecipeItem[] =>
  items.map((item) => {
    const swap = swaps.find((s) => s.from === item.ingredientId)
    if (!swap) return item
    return {
      ingredientId: swap.to,
      amount: item.amount === null ? null : item.amount * swap.factor,
    }
  })

export const batchItems = (batch: CookBatch, recipe: Recipe): RecipeItem[] =>
  applySwaps(scaleItems(recipe.items, recipe.portions, batch.portions), batch.swaps)

/**
 * Bedarf je Zutat für den ganzen Plan. Vorgekochtes zählt über den Kochvorgang
 * genau einmal. Fehlende Rezepte meldet `checkPlan`.
 */
export const planDemand = (
  plan: Plan,
  recipes: ById<Recipe>,
  ingredients: ById<Ingredient>,
): Map<string, number> => {
  const demand = new Map<string, number>()
  const add = (items: readonly RecipeItem[]) => {
    for (const { ingredientId, amount } of items) {
      if (amount === null || ingredients.get(ingredientId)?.alwaysAvailable) continue
      demand.set(ingredientId, (demand.get(ingredientId) ?? 0) + amount)
    }
  }
  for (const batch of plan.batches) {
    const recipe = recipes.get(batch.recipeId)
    if (recipe) add(batchItems(batch, recipe))
  }
  for (const entry of Object.values(plan.slots)) {
    if (entry?.kind === 'simple') add(entry.items)
  }
  add(plan.snacks)
  return demand
}
