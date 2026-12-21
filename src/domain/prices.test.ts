import { describe, expect, it } from 'vitest'
import { ingredient, prices } from './fixtures'
import { resolvePrice } from './prices'
import type { OwnPrice } from './types'

const own = (over: Partial<OwnPrice> = {}): OwnPrice => ({
  id: 'o', ingredientId: 'x', storeId: 's1', cents: 111, packSize: 500, date: '2026-12-27', createdAt: '2026-12-27T10:00:00Z', ...over,
})
const resolve = (over: Parameters<typeof prices>[0]) => resolvePrice(ingredient(), prices(over))

describe('resolvePrice', () => {
  it('zieht den eigenen Preis der Schätzung vor und lässt ihn vom Faktor unberührt', () => {
    expect(resolve({ ownPrices: [own()], factor: 1.1 })).toEqual({ cents: 111, origin: 'own', date: '2026-12-27' })
    expect(resolve({ factor: 1.1 })).toEqual({ cents: 110, origin: 'estimate', date: null })
  })
  it('ignoriert andere Filialen und Zutaten', () => {
    expect(resolve({ ownPrices: [own({ storeId: 's2' }), own({ ingredientId: 'y' })] })?.origin).toBe('estimate')
    expect(resolve({ storeId: null, ownPrices: [own()] })?.origin).toBe('estimate')
  })
  it('nimmt den zuletzt erfassten Preis', () => {
    const ownPrices = [own({ cents: 1 }), own({ cents: 3, createdAt: '2026-12-27T18:00:00Z' }), own({ cents: 2, createdAt: '2026-12-01T09:00:00Z' })]
    expect(resolve({ ownPrices })?.cents).toBe(3)
  })
  it('rechnet um, wenn sich die Packungsgröße geändert hat', () => {
    expect(resolvePrice(ingredient({ packSize: 1000 }), prices({ ownPrices: [own()] }))?.cents).toBe(222)
  })
  it('erfindet keinen Preis', () => {
    expect(resolvePrice(ingredient({ estimatedPrice: null }), prices())).toBeNull()
  })
})
