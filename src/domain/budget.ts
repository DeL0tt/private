import type { Cents } from './types'

export const TIGHT_FROM = 0.9

export type BudgetLevel = 'ok' | 'tight' | 'over'

export interface BudgetStatus {
  level: BudgetLevel
  /** Füllung des Rings von 0 bis 1. */
  fill: number
  /** Gerundete Schätzung in ganzen Euro. */
  euros: number
  /** Überschreitung in ganzen Euro. 0 heißt "knapp drüber", wenn `level` "over" ist. */
  overEuros: number
}

/** Rundet erst hier, gerechnet wird überall sonst auf den Cent. */
export const budgetStatus = (total: Cents, budget: Cents): BudgetStatus => ({
  level: total > budget ? 'over' : total > 0 && total >= budget * TIGHT_FROM ? 'tight' : 'ok',
  fill: total === 0 ? 0 : budget <= 0 ? 1 : Math.min(1, total / budget),
  euros: Math.round(total / 100),
  overEuros: Math.max(0, Math.round((total - budget) / 100)),
})
