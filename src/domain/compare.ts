import type { ShoppingList } from './shopping'
import type { Cents } from './types'

/** So viele Posten brauchen in beiden Märkten einen echten, aktuellen Preis. */
export const MIN_REAL_SHARE = 0.8

export interface StoreCoverage {
  total: Cents
  items: number
  /** Posten mit eigenem oder gemeldetem Preis, der nicht veraltet ist. */
  realPrices: number
}

export type Verdict = 'a' | 'b' | 'equal' | 'notEnoughPrices'

const coverage = ({ lines, totals }: ShoppingList): StoreCoverage => ({
  total: totals.total,
  items: lines.length,
  realPrices: lines.filter((l) => l.price && l.price.origin !== 'estimate' && !l.price.stale).length,
})

/** Vergleicht dieselbe Liste in zwei Märkten und urteilt nur bei genug echten Preisen. */
export const compareStores = (
  a: ShoppingList,
  b: ShoppingList,
): { a: StoreCoverage; b: StoreCoverage; verdict: Verdict } => {
  const result = { a: coverage(a), b: coverage(b) }
  const reliable = [a, b].every((list) => {
    const { items, realPrices } = coverage(list)
    return items > 0 && list.totals.unpriced === 0 && realPrices / items >= MIN_REAL_SHARE
  })
  const diff = result.a.total - result.b.total
  const verdict = !reliable ? 'notEnoughPrices' : diff === 0 ? 'equal' : diff < 0 ? 'a' : 'b'
  return { ...result, verdict }
}
