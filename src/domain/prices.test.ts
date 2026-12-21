import { describe, expect, it } from 'vitest'
import { ingredient, prices, product } from './fixtures'
import { resolvePrice } from './prices'
import type { OwnPrice, ReportedPrice } from './types'

const own = (over: Partial<OwnPrice>): OwnPrice => ({
  id: 'o', productId: 'p', storeId: 's1', cents: 111, date: '2026-12-27', createdAt: '2026-12-27T10:00:00Z', ...over,
})
const reported = (over: Partial<ReportedPrice>): ReportedPrice => ({
  id: 'r', source: 'test', productId: 'p', chainId: 'c1', storeId: null, cents: 222, date: '2026-12-01', ...over,
})
const resolve = (over: Parameters<typeof prices>[0]) => resolvePrice(product(), ingredient(), prices(over))

describe('resolvePrice', () => {
  const chain = reported({ id: 'r1', cents: 300, date: '2027-01-01' })
  const branch = reported({ id: 'r2', storeId: 's1', cents: 250 })

  it('hält die Reihenfolge der Herkunft ein, auch wenn nachrangige Preise neuer sind', () => {
    expect(resolve({ ownPrices: [own({})], reportedPrices: [chain, branch] })).toMatchObject({ cents: 111, origin: 'own', ageDays: 6 })
    expect(resolve({ reportedPrices: [chain, branch] })).toMatchObject({ cents: 250, origin: 'reportedStore' })
    expect(resolve({ reportedPrices: [chain] })).toMatchObject({ cents: 300, origin: 'reportedChain' })
    expect(resolve({})).toMatchObject({ cents: 100, origin: 'estimate', date: null })
  })
  it('ignoriert andere Filialen, Ketten und Produkte sowie Preise aus der Zukunft', () => {
    const result = resolve({
      ownPrices: [own({ storeId: 's2' }), own({ productId: 'q' }), own({ date: '2027-02-01' })],
      reportedPrices: [reported({ chainId: 'c2' })],
    })
    expect(result?.origin).toBe('estimate')
  })
  it('nimmt den neuesten eigenen Preis, am selben Tag den zuletzt erfassten', () => {
    const result = resolve({
      ownPrices: [
        own({ cents: 1, date: '2026-12-01' }),
        own({ cents: 3, createdAt: '2026-12-27T18:00:00Z' }),
        own({ cents: 2, createdAt: '2026-12-27T09:00:00Z' }),
      ],
    })
    expect(result?.cents).toBe(3)
  })
  it('markiert Preise erst nach mehr als 60 Tagen als veraltet', () => {
    expect(resolve({ ownPrices: [own({ date: '2026-11-03' })] })).toMatchObject({ ageDays: 60, stale: false })
    expect(resolve({ ownPrices: [own({ date: '2026-11-02' })] })).toMatchObject({ ageDays: 61, stale: true })
  })
  it('nutzt Angebote bis einschließlich Enddatum, danach den normalen Preis', () => {
    const ownPrices = [own({ cents: 179 }), own({ cents: 99, offerUntil: '2027-01-02', date: '2026-12-28' })]
    expect(resolve({ ownPrices })).toMatchObject({ cents: 99, offerUntil: '2027-01-02' })
    expect(resolve({ ownPrices, today: '2027-01-03' })).toMatchObject({ cents: 179, offerUntil: null })
    expect(resolve({ ownPrices, shoppingDate: '2027-01-09' })).toMatchObject({ cents: 179 })
  })
  it('rechnet Schätzpreise auf die Packungsgröße um und erfindet keine Preise', () => {
    expect(resolvePrice(product({ packSize: 250 }), ingredient(), prices())?.cents).toBe(50)
    expect(resolvePrice(product(), ingredient({ estimatedPrice: null }), prices())).toBeNull()
  })
})
