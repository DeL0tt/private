import { newId } from '../../data/actions'
import { EQUIPMENT, type Profile } from '../../domain/types'
import { t } from '../../i18n'

export const newHousehold = (count: number): Profile => ({
  id: newId(),
  name: count === 0 ? t('household.first') : t('household.next', { number: count + 1 }),
  persons: 1,
  budget: 3500,
  diet: 'all',
  allergies: [],
  dislikes: [],
  equipment: [...EQUIPMENT],
  homeStoreId: null,
})

export const parseDislikes = (text: string): string[] => [
  ...new Set(text.split(/[,;\n]/).map((s) => s.trim().slice(0, 60)).filter(Boolean)),
]
