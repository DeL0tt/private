import type { PriceContext } from './prices'
import type { Ingredient } from './types'

export const ingredient = (over: Partial<Ingredient> = {}): Ingredient => ({
  id: 'x',
  name: 'Testzutat',
  unit: 'g',
  packSize: 500,
  department: 'other',
  storable: false,
  alwaysAvailable: false,
  estimatedPrice: 100,
  origin: 'plant',
  allergens: [],
  ...over,
})
export const prices = (over: Partial<PriceContext> = {}): PriceContext => ({
  storeId: 's1',
  ownPrices: [],
  factor: 1,
  ...over,
})
