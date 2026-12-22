import { useRegisterSW } from 'virtual:pwa-register/react'
import { t } from '../i18n'
import { Button } from './controls'

/** Meldet eine neue Fassung der App. Geladen wird sie erst auf Tipp. */
export const UpdateNotice = () => {
  const {
    needRefresh: [isWaiting],
    updateServiceWorker,
  } = useRegisterSW()
  return (
    isWaiting && (
      <p role="status" className="mb-4 flex items-center justify-between gap-3 border-b border-line pb-2">
        {t('app.update')}
        <Button
          onClick={() => {
            void updateServiceWorker(true)
          }}
        >
          {t('app.reload')}
        </Button>
      </p>
    )
  )
}
