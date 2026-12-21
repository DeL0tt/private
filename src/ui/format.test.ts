import { expect, it } from 'vitest'
import { t } from '../i18n'
import { formatAmount, formatDay, formatMoney } from './format'

it('formatiert Geld, Mengen und Tage auf Deutsch', () => {
  expect(formatMoney(3181).replace(/\s/g, ' ')).toBe('31,81 €')
  expect(formatAmount(750, 'g')).toBe('750 g')
  expect(formatAmount(1500, 'g')).toBe('1,5 kg')
  expect(formatDay('2027-01-03')).toBe('Sonntag, 3.1.')
  expect(t('plan.shopping', { date: 'Samstag' })).toBe('Einkauf am Samstag')
})
