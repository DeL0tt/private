import { describe, expect, it } from 'vitest'
import { budgetStatus } from './budget'

describe('budgetStatus', () => {
  it('warnt ab 90 % und erst über dem Budget mit "drüber"', () => {
    expect(budgetStatus(3149, 3500).level).toBe('ok')
    expect(budgetStatus(3150, 3500).level).toBe('tight')
    expect(budgetStatus(3500, 3500).level).toBe('tight')
    expect(budgetStatus(3501, 3500)).toEqual({ level: 'over', fill: 1, euros: 35, overEuros: 0 })
  })
})
