import type { Profile } from '../../domain/types'
import { t } from '../../i18n'
import { CheckGroup, SelectField, TextField } from '../../ui/controls'
import { ALLERGEN_OPTIONS, DIET_OPTIONS, EQUIPMENT_OPTIONS } from './options'

/** Essen und Küche eines Haushalts, für Einrichtung und Einstellungen. */
export const FoodFields = ({
  profile,
  dislikes,
  onProfile,
  onDislikes,
}: {
  profile: Profile
  dislikes: string
  onProfile: (part: Partial<Profile>) => void
  onDislikes: (text: string) => void
}) => (
  <>
    <SelectField
      label={t('household.diet')}
      value={profile.diet}
      options={DIET_OPTIONS}
      onValue={(diet) => {
        onProfile({ diet })
      }}
    />
    <TextField
      label={t('household.dislikes')}
      hint={t('household.dislikesHint')}
      value={dislikes}
      maxLength={500}
      onText={onDislikes}
    />
    <CheckGroup
      label={t('household.equipment')}
      options={EQUIPMENT_OPTIONS}
      values={profile.equipment}
      onValues={(equipment) => {
        onProfile({ equipment })
      }}
    />
    <CheckGroup
      label={t('household.allergies')}
      hint={t('issue.allergyBasis')}
      options={ALLERGEN_OPTIONS}
      values={profile.allergies}
      onValues={(allergies) => {
        onProfile({ allergies })
      }}
    />
  </>
)
