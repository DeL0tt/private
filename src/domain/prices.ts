import { daysBetween } from './dates'
import type { Cents, Ingredient, IsoDate, OwnPrice, Product, ReportedPrice, Store } from './types'

/** Ältere Preise gelten als veraltet. */
export const STALE_AFTER_DAYS = 60

export type PriceOrigin = 'own' | 'reportedStore' | 'reportedChain' | 'estimate'

export interface ResolvedPrice {
  cents: Cents
  origin: PriceOrigin
  /** `null` bei Schätzpreisen, sie haben kein Alter. */
  date: IsoDate | null
  ageDays: number | null
  stale: boolean
  offerUntil: IsoDate | null
}

export interface PriceContext {
  store: Store | null
  ownPrices: readonly OwnPrice[]
  reportedPrices: readonly ReportedPrice[]
  today: IsoDate
  /** Angebote müssen am Einkaufstag noch gelten. */
  shoppingDate?: IsoDate
}

/** Jede Zutat hat ein Standardprodukt, solange kein konkretes gewählt ist. */
export const genericProduct = (ingredient: Ingredient): Product => ({
  id: `generic:${ingredient.id}`,
  ingredientId: ingredient.id,
  name: ingredient.name,
  brand: null,
  packSize: ingredient.packSize,
  barcode: null,
})

const newestFirst = (a: { date: IsoDate; createdAt?: string }, b: typeof a): number =>
  b.date.localeCompare(a.date) || (b.createdAt ?? '').localeCompare(a.createdAt ?? '')

/**
 * Reihenfolge: eigener Preis dieser Filiale, gemeldeter Preis dieser Filiale,
 * gemeldeter Preis derselben Kette, Schätzpreis. Ein laufendes Angebot geht dem
 * normalen eigenen Preis vor.
 */
export const resolvePrice = (
  product: Product,
  ingredient: Ingredient,
  { store, ownPrices, reportedPrices, today, shoppingDate = today }: PriceContext,
): ResolvedPrice | null => {
  const found = (
    price: { cents: Cents; date: IsoDate; offerUntil?: IsoDate },
    origin: PriceOrigin,
  ): ResolvedPrice => {
    const ageDays = daysBetween(price.date, today)
    return {
      cents: price.cents,
      origin,
      date: price.date,
      ageDays,
      stale: ageDays > STALE_AFTER_DAYS,
      offerUntil: price.offerUntil ?? null,
    }
  }

  if (store) {
    const offersOn = shoppingDate > today ? shoppingDate : today
    const own = ownPrices
      .filter((p) => p.productId === product.id && p.storeId === store.id && p.date <= today)
      .sort(newestFirst)
    const current =
      own.find((p) => p.offerUntil !== undefined && p.offerUntil >= offersOn) ??
      own.find((p) => p.offerUntil === undefined)
    if (current) return found(current, 'own')

    const reported = reportedPrices
      .filter((p) => p.productId === product.id && p.chainId === store.chainId && p.date <= today)
      .sort(newestFirst)
    const sameStore = reported.find((p) => p.storeId === store.id)
    if (sameStore) return found(sameStore, 'reportedStore')
    if (reported[0]) return found(reported[0], 'reportedChain')
  }

  if (ingredient.estimatedPrice === null) return null
  return {
    // Andere Packungsgröße: Der Schätzpreis wird anteilig umgerechnet.
    cents: Math.round((ingredient.estimatedPrice * product.packSize) / ingredient.packSize),
    origin: 'estimate',
    date: null,
    ageDays: null,
    stale: false,
    offerUntil: null,
  }
}
