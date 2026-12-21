import type { ById } from './demand'
import { genericProduct, resolvePrice, type PriceContext, type ResolvedPrice } from './prices'
import {
  DEPARTMENTS,
  type Amounts,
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

/** Schlüssel, unter dem ein eigener Posten in `ListState.bought` steht. */
export const customKey = (item: CustomItem): string => `custom:${item.id}`

export const lineAmount = (line: ShoppingLine): number => line.packs * line.product.packSize

export const isBought = (line: ShoppingLine, bought: Amounts): boolean =>
  (bought[line.ingredient.id] ?? 0) >= lineAmount(line) - EPSILON

/** Alles auf der Liste als gekauft, bereits Abgehaktes bleibt mindestens so viel. */
export const buyAll = (list: Pick<ShoppingList, 'lines' | 'customItems'>, bought: Amounts): Amounts => ({
  ...bought,
  ...Object.fromEntries(
    list.lines.map((l) => [l.ingredient.id, Math.max(lineAmount(l), bought[l.ingredient.id] ?? 0)]),
  ),
  ...Object.fromEntries(list.customItems.map((c) => [customKey(c), c.packs])),
})

/**
 * Vorrat nach dem Zeitraum. Reste haltbarer Zutaten bleiben, Reste frischer
 * Zutaten entfallen. Zutaten, die weder verplant noch gekauft sind, bleiben unverändert.
 */
export const stockAfter = (input: {
  demand: ReadonlyMap<string, number>
  ingredients: ById<Ingredient>
  stock: ReadonlyMap<string, number>
  bought: Amounts
}): Map<string, number> => {
  const next = new Map(input.stock)
  for (const id of new Set([...input.demand.keys(), ...Object.keys(input.bought)])) {
    const ingredient = input.ingredients.get(id)
    if (!ingredient) continue
    const rest = (input.stock.get(id) ?? 0) + (input.bought[id] ?? 0) - (input.demand.get(id) ?? 0)
    if (!ingredient.storable && !input.demand.has(id)) continue
    if (ingredient.storable && rest > EPSILON) next.set(id, rest)
    else next.delete(id)
  }
  return next
}

/** Nimmt einen Abschluss zurück, ohne spätere Korrekturen am Vorrat zu verlieren. */
export const undoStock = (
  current: ReadonlyMap<string, number>,
  { stockBefore, stockAfter: after }: { stockBefore: Amounts; stockAfter: Amounts },
): Map<string, number> => {
  const next = new Map(current)
  for (const id of new Set([...Object.keys(stockBefore), ...Object.keys(after)])) {
    const amount = (current.get(id) ?? 0) + (stockBefore[id] ?? 0) - (after[id] ?? 0)
    if (amount > EPSILON) next.set(id, amount)
    else next.delete(id)
  }
  return next
}
