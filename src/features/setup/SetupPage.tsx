import { useEffect, useRef, useState } from 'react'
import { setUp, type NewPlan } from '../../data/actions'
import { t } from '../../i18n'
import { Button, ErrorText, Ready, SelectField, Stepper } from '../../ui/controls'
import { go } from '../../ui/router'
import { storage, useSave, useWatch } from '../../ui/storage'
import { FoodFields } from '../settings/FoodFields'
import { newHousehold, parseDislikes } from '../settings/household'
import { fromStoreDraft, storeDraft, StoreFields } from '../stores/StoreFields'
import { loadStores, type StoreEntry } from '../stores/storeLabel'
import { defaultWeek, PeriodForm } from '../weeks/PeriodDialogs'

const load = async () => ({ count: (await storage.profiles.list()).length, stores: await loadStores() })
const STEPS = ['week', 'food', 'store'] as const
const NEW_STORE = 'new'

/** Drei kurze Schritte bis zur ersten Woche. Jeder lässt sich überspringen. */
export const SetupPage = () => (
  <Ready of={useWatch(load)}>{({ count, stores }) => <Setup count={count} stores={stores} />}</Ready>
)

const Setup = ({ count, stores }: { count: number; stores: StoreEntry[] }) => {
  const [step, setStep] = useState(0)
  const [profile, setProfile] = useState(() => newHousehold(count))
  const [plan, setPlan] = useState<NewPlan>(() => defaultWeek(profile.budget))
  const [dislikes, setDislikes] = useState('')
  const [storeId, setStoreId] = useState(stores[0]?.store.id ?? NEW_STORE)
  const [draft, setDraft] = useState(() => storeDraft(null))
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const { failed, save } = useSave()
  const heading = useRef<HTMLHeadingElement>(null)
  const shown = useRef(0)
  useEffect(() => {
    if (shown.current === step) return
    shown.current = step
    heading.current?.focus()
    window.scrollTo(0, 0)
  }, [step])

  const finish = (withStore: boolean) => {
    const isNew = withStore && storeId === NEW_STORE
    const newStore = isNew ? fromStoreDraft(draft, null) : null
    if (newStore && 'error' in newStore) {
      setError(newStore.error)
      return
    }
    setSaving(true)
    const homeStoreId = withStore && !isNew ? storeId : null
    save(
      setUp(storage, { profile: { ...profile, homeStoreId, budget: plan.budget }, plan, newStore }).finally(() => {
        setSaving(false)
      }),
      () => {
        // Bittet den Browser, die Daten bei wenig Speicherplatz nicht zu löschen.
        void navigator.storage?.persist?.().catch(() => false)
        go('/plan')
      },
    )
  }
  const name = STEPS[step] ?? 'week'

  return (
    <div className="max-w-xl">
      <p className="text-muted">{t('setup.step', { step: step + 1, steps: STEPS.length })}</p>
      <h1 ref={heading} tabIndex={-1} className="text-3xl font-bold outline-none">
        {t(`setup.${name}`)}
      </h1>
      <p className="mt-2 mb-5 text-muted">{t(`setup.${name}Text`)}</p>

      {name === 'week' && (
        <PeriodForm
          initial={plan}
          submit={t('setup.next')}
          failed={failed}
          hideName
          secondary={
            <Button
              look="quiet"
              disabled={saving}
              onClick={() => {
                finish(false)
              }}
            >
              {t('setup.skipAll')}
            </Button>
          }
          onSubmit={(values) => {
            setPlan(values)
            setStep(1)
          }}
        >
          <Stepper
            label={t('period.persons')}
            value={profile.persons}
            onValue={(persons) => {
              setProfile({ ...profile, persons })
            }}
          />
        </PeriodForm>
      )}

      {name === 'food' && (
        <form
          noValidate
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault()
            setProfile({ ...profile, dislikes: parseDislikes(dislikes) })
            setStep(2)
          }}
        >
          <FoodFields
            profile={profile}
            dislikes={dislikes}
            onProfile={(part) => {
              setProfile({ ...profile, ...part })
            }}
            onDislikes={setDislikes}
          />
          <div className="flex flex-wrap gap-3">
            <Button type="submit" look="primary">
              {t('setup.next')}
            </Button>
            <Button
              onClick={() => {
                setStep(0)
              }}
            >
              {t('action.back')}
            </Button>
          </div>
        </form>
      )}

      {name === 'store' && (
        <form
          noValidate
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault()
            if (!saving) finish(true)
          }}
        >
          {stores.length > 0 && (
            <SelectField
              label={t('list.store')}
              value={storeId}
              options={[
                ...stores.map(({ store, label }) => ({ value: store.id, label })),
                { value: NEW_STORE, label: t('setup.newStore') },
              ]}
              onValue={setStoreId}
            />
          )}
          {storeId === NEW_STORE && <StoreFields draft={draft} onDraft={setDraft} />}
          {error && <ErrorText>{error}</ErrorText>}
          {failed && <ErrorText>{t('app.saveError')}</ErrorText>}
          <div className="flex flex-wrap gap-3">
            <Button type="submit" look="primary" disabled={saving}>
              {t('setup.finish')}
            </Button>
            <Button
              onClick={() => {
                setStep(1)
              }}
            >
              {t('action.back')}
            </Button>
            <Button
              look="quiet"
              disabled={saving}
              onClick={() => {
                finish(false)
              }}
            >
              {t('setup.skipStore')}
            </Button>
          </div>
        </form>
      )}
    </div>
  )
}
