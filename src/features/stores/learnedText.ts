import type { Learned } from '../../domain/learning'
import { t, tn } from '../../i18n'

/** Beschreibt den gelernten Unterschied zur Schätzung, `null` ohne Kassensummen. */
export const learnedText = ({ factor, receipts }: Learned): string | null => {
  if (receipts === 0) return null
  const percent = Math.round((factor - 1) * 100)
  const difference =
    percent === 0
      ? t('learned.same')
      : t(percent > 0 ? 'learned.more' : 'learned.less', { percent: Math.abs(percent) })
  return `${difference} (${tn('learned.from', receipts)})`
}
