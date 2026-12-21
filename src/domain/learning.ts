import type { ById } from './demand'
import { resolvePrice, type PriceContext } from './prices'
import { customKey } from './shopping'
import type { Amounts, Cents, CustomItem, Ingredient, Receipt } from './types'

/** Unter 5 € Schätzpreisen sagt eine Kassensumme zu wenig aus. */
export const MIN_ESTIMATED: Cents = 500
/** Weiter kann ein einzelner Einkauf nicht abweichen, z. B. weil Waschmittel dabei war. */
const RATIO_LIMITS = { min: 0.7, max: 1.4 }
/** Ältere Einkäufe zählen nicht mehr, damit Preisänderungen ankommen. */
const MAX_RECEIPTS = 10

type Basis = Pick<Receipt, 'estimated' | 'known' | 'unpriced'>

/** Teilt das Gekaufte in geschätzte und bekannte Kosten, ohne den bisher gelernten Faktor. */
export const receiptBasis = (
  bought: Amounts,
  customItems: readonly CustomItem[],
  ingredients: ById<Ingredient>,
  prices: PriceContext,
): Basis => {
  const basis: Basis = { estimated: 0, known: 0, unpriced: 0 }
  for (const [id, amount] of Object.entries(bought)) {
    const ingredient = ingredients.get(id)
    if (!ingredient) continue
    const price = resolvePrice(ingredient, { ...prices, factor: 1 })
    if (!price) {
      basis.unpriced += 1
      continue
    }
    const cents = Math.round((price.cents * amount) / ingredient.packSize)
    if (price.origin === 'own') basis.known += cents
    else basis.estimated += cents
  }
  for (const item of customItems) {
    const packs = bought[customKey(item)]
    if (packs === undefined) continue
    if (item.cents === null) basis.unpriced += 1
    else basis.known += item.cents * packs
  }
  return basis
}

export type ReceiptProblem = 'unpriced' | 'tooLittle'

/** Warum sich aus einer Kassensumme nichts lernen lässt. */
export const receiptProblem = (receipt: Pick<Receipt, 'total' | keyof Basis>): ReceiptProblem | null => {
  if (receipt.unpriced > 0) return 'unpriced'
  return receipt.estimated < MIN_ESTIMATED || receipt.total <= receipt.known ? 'tooLittle' : null
}

export interface Learned {
  factor: number
  /** So viele Einkäufe stecken im Faktor. */
  receipts: number
}

/**
 * Durchschnitt der letzten Einkäufe eines Markts, zusammen mit einem gedachten
 * Einkauf "wie geschätzt". So verschiebt ein einzelner Bon den Wert nur halb.
 */
export const learnedFactor = (receipts: readonly Receipt[]): Learned => {
  const ratios = receipts
    .filter((r) => receiptProblem(r) === null)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, MAX_RECEIPTS)
    .map((r) => {
      const ratio = (r.total - r.known) / r.estimated
      return Math.min(RATIO_LIMITS.max, Math.max(RATIO_LIMITS.min, ratio))
    })
  return {
    factor: ratios.reduce((sum, r) => sum + r, 1) / (ratios.length + 1),
    receipts: ratios.length,
  }
}
