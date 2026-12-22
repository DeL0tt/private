import type { Chain, Ingredient, Plan, Profile, Recipe, Store, Swap } from '../domain/types'
import chainsJson from './chains.json'
import demoJson from './demo.json'
import ingredientsJson from './ingredients.json'
import recipesJson from './recipes.json'
import swapsJson from './swaps.json'

export interface DemoData {
  stores: Store[]
  profile: Profile
  ingredients: Ingredient[]
  recipes: Recipe[]
  plan: Plan
}

export const builtInChains: Chain[] = chainsJson
// JSON-Importe kennen nur `string` statt der engeren Typen. Der Seed-Test prüft den Inhalt.
/** Grundausstattung mit groben Schätzpreisen, siehe Hinweise in CLAUDE.md. */
export const builtInIngredients = ingredientsJson as Ingredient[]
/** Sinnvolle Tauschpaare. Ob einer spart, rechnet `domain/suggest.ts` je Woche aus. */
export const swapOptions: Swap[] = swapsJson
export const builtInRecipes = recipesJson as Recipe[]
export const demo = { ...demoJson, ingredients: builtInIngredients, recipes: builtInRecipes } as DemoData
