import type { Cents, Ingredient, IsoDate, OwnPrice } from './types'

export type PriceOrigin = 'own' | 'estimate'

export interface ResolvedPrice {
  cents: Cents
  origin: PriceOrigin
  /** Tag der Erfassung, `null` bei Schätzpreisen. */
  date: IsoDate | null
}

export interface PriceContext {
  /** Ohne Markt gelten nur Schätzpreise. */
  storeId: string | null
  ownPrices: readonly OwnPrice[]
  /** Gelernter Faktor des Markts, 1 heißt "wie geschätzt". */
  factor: number
}

export const newestPrice = (
  prices: readonly OwnPrice[],
  ingredientId: string,
  storeId: string,
): OwnPrice | undefined =>
  prices
    .filter((p) => p.ingredientId === ingredientId && p.storeId === storeId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]

/**
 * Preis einer Packung: der neueste eigene Preis aus genau diesem Markt, sonst der
 * Schätzpreis mal gelerntem Faktor. Eigene Preise bleiben vom Faktor unberührt.
 */
export const resolvePrice = (
  ingredient: Ingredient,
  { storeId, ownPrices, factor }: PriceContext,
): ResolvedPrice | null => {
  const own = storeId === null ? undefined : newestPrice(ownPrices, ingredient.id, storeId)
  if (own) {
    // Hat sich die Packungsgröße seit der Erfassung geändert, zählt der Preis anteilig.
    const cents = Math.round((own.cents * ingredient.packSize) / own.packSize)
    return { cents, origin: 'own', date: own.date }
  }
  if (ingredient.estimatedPrice === null) return null
  return { cents: Math.round(ingredient.estimatedPrice * factor), origin: 'estimate', date: null }
}
