import type { PlanView } from '../../data/loadPlan'
import { slotKey } from '../../domain/dates'
import { batchSlots } from '../../domain/planEdit'
import type { SlotRef } from '../../domain/types'
import { t, tn } from '../../i18n'
import { formatWeekday } from '../../ui/format'
import { mentionsAllergy, planIssueText } from '../../ui/issues'

export interface SlotInfo {
  name: string
  note: string | null
  issues: string[]
  /** Ein Hinweis betrifft Allergien und braucht den Zusatz zur Datengrundlage. */
  allergy: boolean
  /** Gemeinsame Farbe aller Felder eines Kochvorgangs, wenn er für mehrere reicht. */
  tint: string | null
}

const TINTS = ['bg-batch-0', 'bg-batch-1', 'bg-batch-2', 'bg-batch-3']

export const slotInfo = ({ plan, recipes, ingredients, issues }: PlanView, slot: SlotRef): SlotInfo | null => {
  const key = slotKey(slot)
  const entry = plan.slots[key]
  if (!entry) return null
  const batchId = entry.kind === 'batch' ? entry.batchId : null
  const own = issues.filter((i) =>
      i.kind === 'food'
        ? i.where === key || i.where === batchId
        : 'slot' in i
          ? i.slot === key
          : (i.kind === 'missingRecipe' || i.kind === 'equipment') && i.batchId === batchId,
  )
  const texts = own.map((i) => planIssueText(i, ingredients))
  const allergy = mentionsAllergy(own)
  const base = { note: null, issues: texts, allergy, tint: null }
  if (entry.kind === 'out') return { ...base, name: t('plan.out') }
  if (entry.kind === 'simple') return { ...base, name: entry.name }

  const batch = plan.batches.find((b) => b.id === entry.batchId)
  const name = (batch && recipes.get(batch.recipeId)?.name) ?? t('issue.missingRecipe')
  if (!batch) return { ...base, name }
  const shared = plan.batches.filter((b) => batchSlots(plan.slots, b.id).length > 1)
  const index = shared.indexOf(batch)
  const cookedHere = slotKey(batch.cookedAt) === key
  return {
    name,
    issues: texts,
    allergy,
    tint: index < 0 ? null : (TINTS[index % TINTS.length] ?? null),
    note: !cookedHere
      ? t('plan.leftover', { date: formatWeekday(batch.cookedAt.date) })
      : batch.portions > entry.portions
        ? tn('plan.cooksFor', batch.portions)
        : null,
  }
}
