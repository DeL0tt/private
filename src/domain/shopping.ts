import type { ById } from './demand'
import { genericProduct, resolvePrice, type PriceContext, type ResolvedPrice } from './prices'
import {
  DEPARTMENTS,
  type Cents,
  type CustomItem,
  type Department,
  type Ingredient,
  type Product,
} from './types'

/** Fängt Rundungsfehler ab, damit z. B. 0,1 + 0,2 keine Packung zusätzlich ergibt. */
const EPSILON = 1e-6

export const packsNeeded = (need: number, stock: number, packSize: number): number => {
  if (packSize <= 0) throw new RangeError('Die Packungsgröße muss größer als 0 sein')
  return Math.max(0, Math.ceil((need - stock) / packSize - EPSILON))
}

export interface ShoppingLine {
  ingredient: Ingredient
  product: Product
  need: number
  stock: number
  packs: number
  price: ResolvedPrice | null
  /** `null`, wenn etwas zu kaufen ist, aber kein Preis bekannt ist. */
  total: Cents | null
}

export interface ShoppingTotals {
  total: Cents
  remaining: Cents
  /** Anteil der Summe, der auf Schätzpreisen beruht. */
  estimated: Cents
  /** Posten, die in der Summe fehlen, weil kein Preis bekannt ist. */
  unpriced: number
}

export interface ShoppingList {
  /** Zu kaufen, nach Abteilung sortiert. */
  lines: ShoppingLine[]
  /** Vom Vorrat vollständig gedeckt. */
  covered: ShoppingLine[]
  customItems: CustomItem[]
  totals: ShoppingTotals
}

export interface ShoppingInput {
  demand: ReadonlyMap<string, number>
  ingredients: ById<Ingredient>
  stock: ReadonlyMap<string, number>
  /** Gewähltes Produkt je Zutat. Ohne Wahl gilt das Standardprodukt. */
  products: ReadonlyMap<string, Product>
  customItems: readonly CustomItem[]
  budget: Cents
  prices: PriceContext
}

const byDepartment = (a: Department, b: Department) =>
  DEPARTMENTS.indexOf(a) - DEPARTMENTS.indexOf(b)

export const buildShoppingList = (input: ShoppingInput): ShoppingList => {
  const all: ShoppingLine[] = []
  for (const [ingredientId, need] of input.demand) {
    const ingredient = input.ingredients.get(ingredientId)
    if (!ingredient || need <= 0) continue
    const product = input.products.get(ingredientId) ?? genericProduct(ingredient)
    const stock = input.stock.get(ingredientId) ?? 0
    const packs = packsNeeded(need, stock, product.packSize)
    const price = resolvePrice(product, ingredient, input.prices)
    const total = packs === 0 ? 0 : price && price.cents * packs
    all.push({ ingredient, product, need, stock, packs, price, total })
  }
  all.sort(
    (a, b) =>
      byDepartment(a.ingredient.department, b.ingredient.department) ||
      a.ingredient.name.localeCompare(b.ingredient.name, 'de'),
  )

  const lines = all.filter((line) => line.packs > 0)
  const customItems = [...input.customItems].sort((a, b) => byDepartment(a.department, b.department))

  let total = 0
  let estimated = 0
  let unpriced = 0
  for (const line of lines) {
    if (line.total === null) unpriced += 1
    else {
      total += line.total
      if (line.price?.origin === 'estimate') estimated += line.total
    }
  }
  for (const item of customItems) {
    if (item.cents === null) unpriced += 1
    else total += item.cents * item.packs
  }

  return {
    lines,
    covered: all.filter((line) => line.packs === 0),
    customItems,
    totals: { total, remaining: input.budget - total, estimated, unpriced },
  }
}

/** Die teuersten Posten zuerst, für den Hinweis bei überschrittenem Budget. */
export const mostExpensive = (list: ShoppingList, count: number): ShoppingLine[] =>
  list.lines
    .filter((line) => line.total !== null)
    .sort((a, b) => (b.total ?? 0) - (a.total ?? 0))
    .slice(0, count)

/**
 * Vorrat nach dem Zeitraum. Reste haltbarer Zutaten bleiben, Reste frischer
 * Zutaten entfallen. Zutaten außerhalb des Plans bleiben unverändert.
 */
export const carryOver = (
  list: Pick<ShoppingList, 'lines' | 'covered'>,
  stock: ReadonlyMap<string, number>,
): Map<string, number> => {
  const next = new Map(stock)
  for (const line of [...list.lines, ...list.covered]) {
    const rest = line.stock + line.packs * line.product.packSize - line.need
    if (line.ingredient.storable && rest > EPSILON) next.set(line.ingredient.id, rest)
    else next.delete(line.ingredient.id)
  }
  return next
}
