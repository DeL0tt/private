import { checkItems } from './checks'
import { planDemand, type ById } from './demand'
import { swapInWeek } from './planEdit'
import { buildShoppingList, isBought, type ShoppingInput } from './shopping'
import type { Amounts, Cents, Plan, Profile, Recipe, Swap } from './types'

export interface Suggestion {
  swap: Swap
  saving: Cents
}

/** Kleinere Ersparnisse gehen in der Schätzung unter. */
export const MIN_SAVING: Cents = 50

/**
 * Tauschvorschläge, die diese Woche billiger machen. Gerechnet wird mit ganzen
 * Packungen und Vorrat, denn erst dort zeigt sich, ob ein Tausch wirklich spart.
 */
export const suggestSwaps = (
  options: readonly Swap[],
  week: {
    plan: Plan
    profile: Pick<Profile, 'dislikes' | 'allergies' | 'diet'>
    recipes: ById<Recipe>
    input: ShoppingInput
    bought: Amounts
  },
  count = 3,
): Suggestion[] => {
  const { plan, profile, recipes, input, bought } = week
  const now = buildShoppingList(input)
  const open = new Set(now.lines.filter((l) => !isBought(l, bought)).map((l) => l.ingredient.id))
  const best = new Map<string, Suggestion>()
  for (const swap of options) {
    if (!open.has(swap.from) || !input.ingredients.has(swap.to)) continue
    if (checkItems([{ ingredientId: swap.to, amount: 1 }], profile, input.ingredients).length > 0) continue
    const demand = planDemand(swapInWeek(plan, recipes, swap), recipes, input.ingredients)
    const { totals } = buildShoppingList({ ...input, demand })
    const saving = now.totals.total - totals.total
    if (totals.unpriced > now.totals.unpriced || saving < MIN_SAVING) continue
    if (saving > (best.get(swap.from)?.saving ?? 0)) best.set(swap.from, { swap, saving })
  }
  return [...best.values()].sort((a, b) => b.saving - a.saving).slice(0, count)
}
