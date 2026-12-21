import { MEALS, type IsoDate, type Meal, type SlotKey, type SlotRef } from './types'

const DAY = 86_400_000

const toUtc = (date: IsoDate): number => {
  const ms = Date.parse(`${date}T00:00:00Z`)
  if (Number.isNaN(ms)) throw new RangeError(`Ungültiges Datum: ${date}`)
  return ms
}

export const addDays = (date: IsoDate, days: number): IsoDate =>
  new Date(toUtc(date) + days * DAY).toISOString().slice(0, 10)

export const daysBetween = (from: IsoDate, to: IsoDate): number =>
  Math.round((toUtc(to) - toUtc(from)) / DAY)

/** Heutiger Kalendertag in der Zeitzone des Geräts. */
export const localIsoDate = (now: Date): IsoDate =>
  [
    String(now.getFullYear()).padStart(4, '0'),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-')

export const slotKey = ({ date, meal }: SlotRef): SlotKey => `${date}:${meal}`

export const parseSlotKey = (key: SlotKey): SlotRef => {
  const [date = '', meal = ''] = key.split(':')
  return { date, meal: meal as Meal }
}

export const compareSlots = (a: SlotRef, b: SlotRef): number =>
  a.date === b.date
    ? MEALS.indexOf(a.meal) - MEALS.indexOf(b.meal)
    : a.date < b.date
      ? -1
      : 1

/** Alle Felder von Beginn bis Ende, beide eingeschlossen. */
export const slotsInRange = (start: SlotRef, end: SlotRef, meals: readonly Meal[]): SlotRef[] => {
  const result: SlotRef[] = []
  for (let date = start.date; date <= end.date; date = addDays(date, 1)) {
    for (const meal of MEALS) {
      const slot = { date, meal }
      if (meals.includes(meal) && compareSlots(slot, start) >= 0 && compareSlots(slot, end) <= 0) {
        result.push(slot)
      }
    }
  }
  return result
}
