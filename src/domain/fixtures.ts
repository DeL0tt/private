import type { PriceContext } from './prices'
import type { Ingredient, Product, Store } from './types'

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
export const product = (over: Partial<Product> = {}): Product => ({
  id: 'p',
  ingredientId: 'x',
  name: 'Testprodukt',
  brand: null,
  packSize: 500,
  barcode: null,
  ...over,
})
export const store: Store = { id: 's1', chainId: 'c1', name: 'Filiale 1' }
export const prices = (over: Partial<PriceContext> = {}): PriceContext => ({
  store,
  ownPrices: [],
  reportedPrices: [],
  today: '2027-01-02',
  ...over,
})
