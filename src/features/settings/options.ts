import { ALLERGENS, DIETS, EQUIPMENT } from '../../domain/types'
import { t } from '../../i18n'

export const DIET_OPTIONS = DIETS.map((value) => ({ value, label: t(`diet.${value}`) }))
export const ALLERGEN_OPTIONS = ALLERGENS.map((value) => ({ value, label: t(`allergen.${value}`) }))
export const EQUIPMENT_OPTIONS = EQUIPMENT.map((value) => ({ value, label: t(`equipment.${value}`) }))
