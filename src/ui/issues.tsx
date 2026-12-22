import type { FoodIssue, PlanIssue } from '../domain/checks'
import type { ById } from '../domain/demand'
import type { Equipment, Ingredient } from '../domain/types'
import { t } from '../i18n'

export const foodIssueText = (issue: FoodIssue, ingredients: ById<Ingredient>): string => {
  const ingredient = ingredients.get(issue.ingredientId)?.name ?? ''
  if (issue.kind === 'dislike') return t('issue.dislike', { ingredient, dislike: issue.dislike })
  if (issue.kind === 'allergy') return t('issue.allergy', { ingredient, allergen: t(`allergen.${issue.allergen}`) })
  return t(`issue.${issue.kind}`, { ingredient })
}

export const equipmentText = (equipment: Equipment): string =>
  t('issue.equipment', { equipment: t(`equipment.${equipment}`) })

export const planIssueText = (issue: PlanIssue, ingredients: ById<Ingredient>): string => {
  if (issue.kind === 'food') return foodIssueText(issue.issue, ingredients)
  if (issue.kind === 'leftoverTooOld') return t('issue.leftoverTooOld', { days: issue.days })
  if (issue.kind === 'eatenBeforeCooked') return t('issue.eatenBeforeCooked')
  if (issue.kind === 'equipment') return equipmentText(issue.equipment)
  return t('issue.missingRecipe')
}

const aboutAllergy = (issue: FoodIssue) => issue.kind === 'allergy' || issue.kind === 'allergensUnknown'
export const mentionsAllergy = (issues: readonly PlanIssue[]): boolean =>
  issues.some((i) => i.kind === 'food' && aboutAllergy(i.issue))

export const Issues = ({ texts }: { texts: readonly string[] }) =>
  texts.length > 0 && (
    <ul className="text-sm font-medium text-warn">
      {[...new Set(texts)].map((text) => (
        <li key={text}>{text}</li>
      ))}
    </ul>
  )
