import { describe, expect, it } from 'vitest'
import { compareStores } from './compare'
import { applySwaps, byId, scaleItems } from './demand'
import { ingredient, prices } from './fixtures'
import { buildShoppingList, buyAll, isBought, mostExpensive, packsNeeded, stockAfter, undoStock, type ShoppingInput } from './shopping'

const build = (over: Partial<ShoppingInput> = {}) => {
  const items = [
    ingredient({ id: 'a', name: 'Apfel', department: 'produce' }),
    ingredient({ id: 'b', name: 'Bohnen', department: 'canned', storable: true, estimatedPrice: 300 }),
    ingredient({ id: 'c', name: 'Chili', department: 'dry', estimatedPrice: null }),
  ]
  return buildShoppingList({
    demand: new Map([['b', 600], ['a', 500]]),
    ingredients: byId(items),
    stock: new Map(),
    products: new Map(),
    customItems: [],
    budget: 1000,
    prices: prices(),
    ...over,
  })
}

describe('packsNeeded', () => {
  it.each([
    [1500, 0, 500, 3],
    [1501, 0, 500, 4],
    [450, 550, 1000, 0],
    [600, 100, 500, 1],
    [0, 0, 500, 0],
    [0.1 + 0.2, 0, 0.3, 1],
  ])('Bedarf %d, Vorrat %d, Packung %d ergibt %d', (need, stock, pack, expected) => {
    expect(packsNeeded(need, stock, pack)).toBe(expected)
  })
  it('lehnt leere Packungen ab', () => {
    expect(() => packsNeeded(1, 0, 0)).toThrow(RangeError)
  })
})

describe('Mengen', () => {
  it('rechnet Portionen um und lässt "nach Geschmack" stehen', () => {
    const items = [{ ingredientId: 'a', amount: 225 }, { ingredientId: 'b', amount: null }]
    expect(scaleItems(items, 3, 2)).toEqual([{ ingredientId: 'a', amount: 150 }, { ingredientId: 'b', amount: null }])
    expect(() => scaleItems(items, 0, 2)).toThrow(RangeError)
  })
  it('tauscht Zutaten mit Umrechnung', () => {
    expect(applySwaps([{ ingredientId: 'a', amount: 200 }], [{ from: 'a', to: 'z', factor: 0.5 }])).toEqual([
      { ingredientId: 'z', amount: 100 },
    ])
  })
})

describe('buildShoppingList', () => {
  it('sortiert nach Abteilung und weist Schätzanteil und Rest aus', () => {
    const list = build({ customItems: [{ id: '1', name: 'Seife', packs: 2, cents: 95, department: 'other' }] })
    expect(list.lines.map((l) => l.ingredient.id)).toEqual(['a', 'b'])
    expect(list.totals).toEqual({ total: 890, estimated: 700, remaining: 110, unpriced: 0 })
    expect(mostExpensive(list, 1).map((l) => l.ingredient.id)).toEqual(['b'])
  })
  it('zählt Posten ohne Preis, statt sie als kostenlos zu führen', () => {
    const list = build({ demand: new Map([['c', 10]]) })
    expect(list.lines[0]?.total).toBeNull()
    expect(list.totals.unpriced).toBe(1)
  })
  it('wird bei überschrittenem Budget negativ', () => {
    expect(build({ budget: 500 }).totals.remaining).toBe(-200)
  })
})

describe('Abhaken', () => {
  const list = build({ customItems: [{ id: '1', name: 'Seife', packs: 2, cents: null, department: 'other' }] })
  const beans = list.lines[1]
  if (!beans) throw new Error('Bohnen fehlen')

  it('gilt nur, solange die gekaufte Menge reicht', () => {
    expect(isBought(beans, {})).toBe(false)
    expect(isBought(beans, { b: 1000 })).toBe(true)
    expect(isBought(beans, { b: 500 })).toBe(false)
  })
  it('kauft alles, ohne schon Gekauftes zu verkleinern', () => {
    expect(buyAll(list, { b: 1500 })).toEqual({ a: 500, b: 1500, 'custom:1': 2 })
  })
})

describe('Vorrat nach dem Einkauf', () => {
  const ingredients = byId([
    ingredient({ id: 'a' }),
    ingredient({ id: 'b', storable: true }),
    ingredient({ id: 'c' }),
    ingredient({ id: 'd', storable: true }),
  ])
  const demand = new Map([['a', 500], ['b', 600]])
  const after = (stock: Map<string, number>, bought: Record<string, number>) =>
    Object.fromEntries(stockAfter({ demand, ingredients, stock, bought }))

  it('behält nur haltbare Reste und lässt Unbeteiligtes stehen', () => {
    expect(after(new Map([['a', 100], ['c', 40]]), { a: 500, b: 1000 })).toEqual({ b: 400, c: 40 })
  })
  it('wird nie negativ, wenn etwas nicht gekauft wurde', () => {
    expect(after(new Map([['b', 100]]), {})).toEqual({})
  })
  it('nimmt auf, was gekauft, aber nicht mehr verplant ist', () => {
    expect(after(new Map(), { d: 500, 'custom:1': 1 })).toEqual({ d: 500 })
  })
  it('lässt sich zurücknehmen und behält spätere Korrekturen', () => {
    const change = { stockBefore: { b: 100 }, stockAfter: { b: 500, d: 50 } }
    expect(Object.fromEntries(undoStock(new Map([['b', 450], ['c', 7]]), change))).toEqual({ b: 50, c: 7 })
  })
})

describe('compareStores', () => {
  const own = (productId: string, cents: number, date = '2026-12-30') => ({
    id: productId, productId: `generic:${productId}`, storeId: 's1', cents, date, createdAt: '',
  })
  const real = (a: number, b: number, date?: string) =>
    build({ prices: prices({ ownPrices: [own('a', a, date), own('b', b, date)] }) })

  it('nennt den günstigeren Markt nur bei genug echten Preisen', () => {
    expect(compareStores(real(100, 200), real(100, 210)).verdict).toBe('a')
    expect(compareStores(real(100, 200), real(100, 200)).verdict).toBe('equal')
    const result = compareStores(real(100, 200), build())
    expect(result.verdict).toBe('notEnoughPrices')
    expect(result.a).toMatchObject({ items: 2, realPrices: 2 })
    expect(result.b).toMatchObject({ items: 2, realPrices: 0 })
  })
  it('zählt veraltete Preise nicht als echt', () => {
    expect(compareStores(real(100, 200), real(90, 100, '2026-01-01')).verdict).toBe('notEnoughPrices')
  })
})
