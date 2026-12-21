import { locale, t } from '../i18n'
import type { Cents, IsoDate, Unit } from '../domain/types'

const money = new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR' })
const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 })
const day = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'numeric', timeZone: 'UTC' })

export const formatMoney = (cents: Cents): string => money.format(cents / 100)
export const formatDay = (date: IsoDate): string => day.format(new Date(`${date}T00:00:00Z`))

export const formatAmount = (amount: number, unit: Unit): string => {
  if (unit === 'g' && amount >= 1000) return `${number.format(amount / 1000)} kg`
  if (unit === 'ml' && amount >= 1000) return `${number.format(amount / 1000)} l`
  return `${number.format(amount)} ${t(`unit.${unit}`)}`
}
