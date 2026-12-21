import { addDays, compareSlots, daysBetween, parseSlotKey, slotKey, slotsInRange } from './dates'
import { MAX_LEFTOVER_DAYS } from './checks'
import type { ById } from './demand'
import type {
  CookBatch,
  IsoDate,
  Meal,
  Plan,
  Recipe,
  RecipeItem,
  SlotEntry,
  SlotKey,
  SlotRef,
  Swap,
} from './types'

export const MAX_PLAN_DAYS = 31

type Slots = Plan['slots']

const entries = (slots: Slots) => Object.entries(slots) as [SlotKey, SlotEntry][]

/** Felder, in denen ein Kochvorgang gegessen wird, der Reihe nach. */
export const batchSlots = (slots: Slots, batchId: string): { slot: SlotRef; portions: number }[] =>
  entries(slots)
    .flatMap(([key, e]) =>
      e.kind === 'batch' && e.batchId === batchId ? [{ slot: parseSlotKey(key), portions: e.portions }] : [],
    )
    .sort((a, b) => compareSlots(a.slot, b.slot))

export const assignedPortions = (plan: Plan, batchId: string): number =>
  batchSlots(plan.slots, batchId).reduce((sum, s) => sum + s.portions, 0)

/**
 * Leert ein Feld. Die gekochte Menge sinkt um die Portionen dieses Feldes. War es
 * das Feld, in dem gekocht wurde, wandert das Kochen zum nächsten Feld mit Resten.
 */
export const clearSlot = (plan: Plan, slot: SlotRef): Plan => {
  const key = slotKey(slot)
  const entry = plan.slots[key]
  if (!entry) return plan
  const slots: Slots = Object.fromEntries(entries(plan.slots).filter(([k]) => k !== key))
  if (entry.kind !== 'batch') return { ...plan, slots }
  const batches = plan.batches.flatMap((batch) => {
    if (batch.id !== entry.batchId) return [batch]
    const rest = batchSlots(slots, batch.id)
    if (!rest[0]) return []
    return [
      {
        ...batch,
        cookedAt: slotKey(batch.cookedAt) === key ? rest[0].slot : batch.cookedAt,
        portions: Math.max(
          batch.portions - entry.portions,
          rest.reduce((sum, r) => sum + r.portions, 0),
        ),
      },
    ]
  })
  return { ...plan, slots, batches }
}

/** Belegt ein Feld mit etwas, das nicht zu einem Kochvorgang gehört. */
export const setEntry = (plan: Plan, slot: SlotRef, entry: Exclude<SlotEntry, { kind: 'batch' }>): Plan => {
  const cleared = clearSlot(plan, slot)
  return { ...cleared, slots: { ...cleared.slots, [slotKey(slot)]: entry } }
}

export const cookInSlot = (
  plan: Plan,
  slot: SlotRef,
  recipeId: string,
  portions: number,
  batchId: string,
): Plan => {
  const cleared = clearSlot(plan, slot)
  const batch: CookBatch = { id: batchId, recipeId, cookedAt: slot, portions, swaps: [] }
  return {
    ...cleared,
    batches: [...cleared.batches, batch],
    slots: { ...cleared.slots, [slotKey(slot)]: { kind: 'batch', batchId, portions } },
  }
}

/** Isst in einem Feld Portionen eines Kochvorgangs. Die gekochte Menge wächst mit. */
export const eatBatchInSlot = (plan: Plan, slot: SlotRef, batchId: string, portions: number): Plan => {
  const key = slotKey(slot)
  const current = plan.slots[key]
  const same = current?.kind === 'batch' && current.batchId === batchId
  const base = same ? plan : clearSlot(plan, slot)
  const delta = portions - (same ? current.portions : 0)
  return {
    ...base,
    batches: base.batches.map((b) => (b.id === batchId ? { ...b, portions: b.portions + delta } : b)),
    slots: { ...base.slots, [key]: { kind: 'batch', batchId, portions } },
  }
}

const mapBatch = (plan: Plan, batchId: string, change: (batch: CookBatch) => CookBatch): Plan => ({
  ...plan,
  batches: plan.batches.map((b) => (b.id === batchId ? change(b) : b)),
})

/** Kocht mehr als verplant ist, aber nie weniger. */
export const setCookedPortions = (plan: Plan, batchId: string, portions: number): Plan =>
  mapBatch(plan, batchId, (b) => ({ ...b, portions: Math.max(portions, assignedPortions(plan, batchId)) }))

/** Kochvorgänge, deren Reste in diesem Feld noch gut sind. */
export const leftoversFor = (plan: Plan, slot: SlotRef): CookBatch[] => {
  const current = plan.slots[slotKey(slot)]
  return plan.batches.filter(
    (b) =>
      compareSlots(b.cookedAt, slot) < 0 &&
      daysBetween(b.cookedAt.date, slot.date) <= MAX_LEFTOVER_DAYS &&
      !(current?.kind === 'batch' && current.batchId === b.id),
  )
}

/** Tauscht eine Zutat nur in einem Kochvorgang. `to === from` nimmt den Tausch zurück. */
export const swapInBatch = (plan: Plan, batchId: string, swap: Swap): Plan =>
  mapBatch(plan, batchId, (b) => ({
    ...b,
    swaps: [...b.swaps.filter((s) => s.from !== swap.from), ...(swap.to === swap.from ? [] : [swap])],
  }))

/** Fasst doppelte Zutaten zusammen. */
const merge = (items: readonly RecipeItem[]): RecipeItem[] => {
  const result = new Map<string, RecipeItem>()
  for (const item of items) {
    const known = result.get(item.ingredientId)
    const amount =
      known && known.amount !== null ? known.amount + (item.amount ?? 0) : item.amount
    result.set(item.ingredientId, { ingredientId: item.ingredientId, amount })
  }
  return [...result.values()]
}

const swapItems = (items: readonly RecipeItem[], { from, to, factor }: Swap): RecipeItem[] =>
  merge(
    items.map((i) =>
      i.ingredientId === from
        ? { ingredientId: to, amount: i.amount === null ? null : i.amount * factor }
        : i,
    ),
  )

export const swapInRecipe = (recipe: Recipe, swap: Swap): Recipe => ({
  ...recipe,
  items: swapItems(recipe.items, swap),
})

/** Tauscht überall im Plan, was nicht schon über das Rezept läuft. */
export const swapInPlan = (plan: Plan, swap: Swap): Plan => ({
  ...plan,
  snacks: swapItems(plan.snacks, swap),
  slots: Object.fromEntries(
    entries(plan.slots).map(([key, e]) => [
      key,
      e.kind === 'simple' ? { ...e, items: swapItems(e.items, swap) } : e,
    ]),
  ),
  batches: plan.batches.map((b) => ({
    ...b,
    swaps: b.swaps
      .filter((s) => s.from !== swap.from)
      .map((s) => (s.to === swap.from ? { ...s, to: swap.to, factor: s.factor * swap.factor } : s))
      .filter((s) => s.from !== s.to),
  })),
})

/** Tauscht eine Zutat in einer ganzen Woche, die Rezepte bleiben unverändert. */
export const swapInWeek = (plan: Plan, recipes: ById<Recipe>, swap: Swap): Plan => ({
  ...swapInPlan({ ...plan, batches: [] }, swap),
  batches: plan.batches.map((b) => {
    const swaps = b.swaps.map((s) =>
      s.to === swap.from ? { ...s, to: swap.to, factor: s.factor * swap.factor } : s,
    )
    const isNew =
      recipes.get(b.recipeId)?.items.some((i) => i.ingredientId === swap.from) &&
      !b.swaps.some((s) => s.from === swap.from)
    return { ...b, swaps: (isNew ? [...swaps, swap] : swaps).filter((s) => s.from !== s.to) }
  }),
})

export const planUses = (plan: Plan, ingredientId: string): boolean =>
  plan.snacks.some((i) => i.ingredientId === ingredientId) ||
  plan.batches.some((b) => b.swaps.some((s) => s.to === ingredientId || s.from === ingredientId)) ||
  entries(plan.slots).some(([, e]) => e.kind === 'simple' && e.items.some((i) => i.ingredientId === ingredientId))

export type PeriodError = 'invalid' | 'order' | 'tooLong' | 'noMeals'

export interface Period {
  start: SlotRef
  end: SlotRef
  meals: Meal[]
}

const isDate = (date: IsoDate) => /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date))

export const checkPeriod = ({ start, end, meals }: Period): PeriodError | null => {
  if (!isDate(start.date) || !isDate(end.date)) return 'invalid'
  if (compareSlots(start, end) > 0) return 'order'
  if (daysBetween(start.date, end.date) >= MAX_PLAN_DAYS) return 'tooLong'
  return slotsInRange(start, end, meals).length === 0 ? 'noMeals' : null
}

const outside = (plan: Plan, period: Period): SlotRef[] => {
  const kept = new Set(slotsInRange(period.start, period.end, period.meals).map(slotKey))
  return entries(plan.slots).flatMap(([key]) => (kept.has(key) ? [] : [parseSlotKey(key)]))
}

/** So viele geplante Mahlzeiten fielen bei diesem Zeitraum weg. */
export const lostByPeriod = (plan: Plan, period: Period): number => outside(plan, period).length

export const changePeriod = (plan: Plan, period: Period): Plan => ({
  ...outside(plan, period).reduce(clearSlot, plan),
  ...period,
})

/** Kopiert einen Plan auf einen neuen Starttag. Gilt für Wochen und Vorlagen. */
export const copyPlan = (
  plan: Plan,
  target: { startDate: IsoDate; name: string; isTemplate: boolean; newId: () => string },
): Plan => {
  const days = daysBetween(plan.start.date, target.startDate)
  const shift = (slot: SlotRef): SlotRef => ({ ...slot, date: addDays(slot.date, days) })
  const ids = new Map(plan.batches.map((b) => [b.id, target.newId()]))
  const idOf = (id: string) => ids.get(id) ?? id
  return {
    ...plan,
    id: target.newId(),
    name: target.name,
    isTemplate: target.isTemplate,
    start: shift(plan.start),
    end: shift(plan.end),
    shoppingDate: addDays(plan.shoppingDate, days),
    batches: plan.batches.map((b) => ({ ...b, id: idOf(b.id), cookedAt: shift(b.cookedAt) })),
    slots: Object.fromEntries(
      entries(plan.slots).map(([key, e]) => [
        slotKey(shift(parseSlotKey(key))),
        e.kind === 'batch' ? { ...e, batchId: idOf(e.batchId) } : e,
      ]),
    ),
  }
}
