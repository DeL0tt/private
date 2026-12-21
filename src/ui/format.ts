import { addDays } from '../domain/dates'
import type { Cents, IsoDate, Unit } from '../domain/types'
import { locale, t } from '../i18n'

const euros = new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR', trailingZeroDisplay: 'stripIfInteger' })
const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 })
const date = (options: Intl.DateTimeFormatOptions) => {
  const format = new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' })
  return (value: IsoDate): string => format.format(new Date(`${value}T00:00:00Z`))
}

/** Nur für Beträge, die der Nutzer selbst gesetzt hat. Schätzungen zeigt der Budget-Ring gerundet. */
export const formatMoney = (cents: Cents): string => euros.format(cents / 100)
export const formatDay = date({ weekday: 'long', day: 'numeric', month: 'numeric' })
export const formatWeekday = date({ weekday: 'long' })
export const formatWeekdayShort = date({ weekday: 'short' })
export const formatDate = date({ day: 'numeric', month: 'numeric', year: 'numeric' })
export const formatDayNumber = date({ day: 'numeric' })

export const formatAmount = (amount: number, unit: Unit): string => {
  if (unit === 'g' && amount >= 1000) return `${number.format(amount / 1000)} kg`
  if (unit === 'ml' && amount >= 1000) return `${number.format(amount / 1000)} l`
  return `${number.format(amount)} ${t(`unit.${unit}`)}`
}

/** Schreibweise für Eingabefelder. */
export const amountInput = (amount: number | null): string =>
  amount === null ? '' : String(Math.round(amount * 100) / 100).replace('.', ',')
export const moneyInput = (cents: Cents | null): string =>
  cents === null ? '' : cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2).replace('.', ',')

/** Liest "1,5" oder "1.5". Alles andere ergibt `null`. */
export const parseAmount = (text: string): number | null => {
  const clean = text.trim().replace(',', '.')
  return /^\d{1,6}(\.\d{1,3})?$/.test(clean) ? Number(clean) : null
}
/** Liest Euro als Cent, ohne den Umweg über Kommazahlen. */
export const parseMoney = (text: string): Cents | null => {
  const match = /^(\d{1,5})(?:[.,](\d{1,2}))?$/.exec(text.trim())
  return match ? Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0')) : null
}

/** Der nächste Montag nach heute. */
export const nextMonday = (today: IsoDate): IsoDate => {
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay()
  return addDays(today, ((8 - weekday) % 7) || 7)
}
