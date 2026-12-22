import { compareSlots, daysBetween, parseSlotKey } from './dates'
import { batchItems, type ById } from './demand'
import type {
  Allergen,
  CookBatch,
  Diet,
  Equipment,
  Ingredient,
  Origin,
  Plan,
  Profile,
  Recipe,
  RecipeItem,
  SlotKey,
} from './types'

export const MAX_LEFTOVER_DAYS = 2

export type FoodIssue =
  | { kind: 'dislike'; ingredientId: string; dislike: string }
  | { kind: 'allergy'; ingredientId: string; allergen: Allergen }
  /** Für diese Zutat sind keine Allergene eingetragen. */
  | { kind: 'allergensUnknown'; ingredientId: string }
  | { kind: 'diet'; ingredientId: string }

export type PlanIssue =
  | { kind: 'food'; where: string; issue: FoodIssue }
  | { kind: 'leftoverTooOld'; slot: SlotKey; batchId: string; days: number }
  | { kind: 'eatenBeforeCooked'; slot: SlotKey; batchId: string }
  | { kind: 'tooManyPortions'; batchId: string; cooked: number; assigned: number }
  | { kind: 'missingBatch'; slot: SlotKey; batchId: string }
  | { kind: 'missingRecipe'; batchId: string; recipeId: string }
  | { kind: 'equipment'; batchId: string; equipment: Equipment }

const ALLOWED: Record<Diet, readonly Origin[]> = {
  all: ['plant', 'animalProduct', 'fish', 'meat'],
  pescetarian: ['plant', 'animalProduct', 'fish'],
  vegetarian: ['plant', 'animalProduct'],
  vegan: ['plant'],
}

/** Grober Wortstamm, damit "Tomaten" auch "Kirschtomate" findet. */
const stem = (word: string): string => {
  const lower = word.toLocaleLowerCase('de')
  return lower.length > 3 ? lower.replace(/(en|er|e|n|s)$/, '') : lower
}
const words = (text: string): string[] => text.split(/[^\p{L}\p{N}]+/u).filter(Boolean)

/** Kurze Wörter müssen ganz passen, sonst fände "Ei" auch "Reis". */
export const matchesDislike = (name: string, dislike: string): boolean => {
  const wanted = words(dislike).map(stem)
  const present = words(name).map(stem)
  return (
    wanted.length > 0 &&
    wanted.every((w) => present.some((p) => (w.length < 4 ? p === w : p.includes(w))))
  )
}

export const checkItems = (
  items: readonly RecipeItem[],
  profile: Pick<Profile, 'dislikes' | 'allergies' | 'diet'>,
  ingredients: ById<Ingredient>,
): FoodIssue[] => {
  const issues: FoodIssue[] = []
  for (const ingredientId of new Set(items.map((item) => item.ingredientId))) {
    const ingredient = ingredients.get(ingredientId)
    if (!ingredient) continue
    for (const dislike of profile.dislikes) {
      if (matchesDislike(ingredient.name, dislike)) {
        issues.push({ kind: 'dislike', ingredientId, dislike })
      }
    }
    if (profile.allergies.length > 0 && ingredient.allergens === null) {
      issues.push({ kind: 'allergensUnknown', ingredientId })
    }
    for (const allergen of ingredient.allergens ?? []) {
      if (profile.allergies.includes(allergen)) issues.push({ kind: 'allergy', ingredientId, allergen })
    }
    if (!ALLOWED[profile.diet].includes(ingredient.origin)) issues.push({ kind: 'diet', ingredientId })
  }
  return issues
}

/** Geräte, die ein Rezept braucht und die in der Küche fehlen. */
export const missingEquipment = (recipe: Recipe, profile: Pick<Profile, 'equipment'>): Equipment[] =>
  (recipe.needs ?? []).filter((e) => !profile.equipment.includes(e))

export const checkPlan = (
  plan: Plan,
  profile: Pick<Profile, 'dislikes' | 'allergies' | 'diet' | 'equipment'>,
  recipes: ById<Recipe>,
  ingredients: ById<Ingredient>,
): PlanIssue[] => {
  const issues: PlanIssue[] = []
  const batches = new Map<string, CookBatch>(plan.batches.map((b) => [b.id, b]))
  const assigned = new Map<string, number>()
  const addFood = (where: string, items: readonly RecipeItem[]) => {
    for (const issue of checkItems(items, profile, ingredients)) issues.push({ kind: 'food', where, issue })
  }

  for (const [key, entry] of Object.entries(plan.slots) as [SlotKey, Plan['slots'][SlotKey]][]) {
    if (entry?.kind === 'simple') addFood(key, entry.items)
    if (entry?.kind !== 'batch') continue
    const { batchId } = entry
    const batch = batches.get(batchId)
    if (!batch) {
      issues.push({ kind: 'missingBatch', slot: key, batchId })
      continue
    }
    assigned.set(batchId, (assigned.get(batchId) ?? 0) + entry.portions)
    const slot = parseSlotKey(key)
    const days = daysBetween(batch.cookedAt.date, slot.date)
    if (compareSlots(slot, batch.cookedAt) < 0) {
      issues.push({ kind: 'eatenBeforeCooked', slot: key, batchId })
    } else if (days > MAX_LEFTOVER_DAYS) {
      issues.push({ kind: 'leftoverTooOld', slot: key, batchId, days })
    }
  }

  for (const batch of plan.batches) {
    const recipe = recipes.get(batch.recipeId)
    if (recipe) {
      addFood(batch.id, batchItems(batch, recipe))
      for (const equipment of missingEquipment(recipe, profile)) {
        issues.push({ kind: 'equipment', batchId: batch.id, equipment })
      }
    } else issues.push({ kind: 'missingRecipe', batchId: batch.id, recipeId: batch.recipeId })
    const portions = assigned.get(batch.id) ?? 0
    if (portions > batch.portions) {
      issues.push({ kind: 'tooManyPortions', batchId: batch.id, cooked: batch.portions, assigned: portions })
    }
  }
  addFood('snacks', plan.snacks)
  return issues
}
