import { useState } from 'react'
import { activeProfile, openProfile, removeProfile } from '../../data/actions'
import { exportAll } from '../../data/exportData'
import { ensureStarter } from '../../data/seed'
import { localIsoDate } from '../../domain/dates'
import type { Profile } from '../../domain/types'
import { t, tn } from '../../i18n'
import { builtInIngredients, builtInRecipes } from '../../seed'
import { Button, buttonClass, Dialog, ErrorText, Ready, Stepper, TextField } from '../../ui/controls'
import { downloadFile } from '../../ui/download'
import { moneyInput, parseMoney } from '../../ui/format'
import { go } from '../../ui/router'
import { storage, useSave, useWatch } from '../../ui/storage'
import { FoodFields } from './FoodFields'
import { parseDislikes } from './household'

const load = async () => ({
  profiles: (await storage.profiles.list()).sort((a, b) => a.name.localeCompare(b.name, 'de')),
  activeId: (await activeProfile(storage))?.id,
})

const saveBackup = async () => {
  downloadFile(await exportAll(storage, localIsoDate(new Date())), t('settings.backupName'))
}

type Open = { kind: 'edit' | 'delete'; profile: Profile } | { kind: 'clear' }

export const SettingsPage = () => {
  const [open, setOpen] = useState<Open | null>(null)
  const { failed, save } = useSave()
  const close = () => {
    setOpen(null)
  }
  return (
    <div className="max-w-2xl">
      <h1 className="text-3xl font-bold">{t('settings.title')}</h1>
      {failed && <ErrorText>{t('app.saveError')}</ErrorText>}

      <section className="mt-6">
        <h2 className="text-xl font-bold">{t('settings.households')}</h2>
        <p className="mt-1 text-muted">{t('settings.householdsText')}</p>
        <Ready of={useWatch(load)}>
          {({ profiles, activeId }) => (
            <ul>
              {profiles.map((profile) => (
                <li key={profile.id} className="border-b border-line py-3">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h3 className="font-semibold">{profile.name}</h3>
                      <p className="text-muted">{tn('household.persons', profile.persons)}</p>
                    </div>
                    {profile.id === activeId ? (
                      <span className="font-medium text-rim">{t('settings.active')}</span>
                    ) : (
                      <Button
                        aria-label={t('settings.switchTo', { name: profile.name })}
                        onClick={() => {
                          save(openProfile(storage, profile.id))
                        }}
                      >
                        {t('settings.switch')}
                      </Button>
                    )}
                  </div>
                  <div className="-ml-2 flex gap-x-3">
                    <Button
                      look="quiet"
                      onClick={() => {
                        setOpen({ kind: 'edit', profile })
                      }}
                    >
                      {t('action.edit')}
                    </Button>
                    <Button
                      look="warn"
                      onClick={() => {
                        setOpen({ kind: 'delete', profile })
                      }}
                    >
                      {t('action.delete')}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Ready>
        <div className="mt-4 flex flex-wrap gap-3">
          <a href="#/setup" className={buttonClass('plain')}>
            {t('settings.addHousehold')}
          </a>
          <a href="#/stores" className={buttonClass('plain')}>
            {t('list.manageStores')}
          </a>
        </div>
      </section>

      <section className="mt-10">
        <h2 className="text-xl font-bold">{t('settings.data')}</h2>
        <p className="mt-1 text-muted">{t('settings.dataText')}</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Button
            look="primary"
            onClick={() => {
              save(saveBackup())
            }}
          >
            {t('settings.backup')}
          </Button>
          <a href="#/import" className={buttonClass('plain')}>
            {t('import.title')}
          </a>
        </div>
        <Button
          look="warn"
          className="mt-3 -ml-2"
          onClick={() => {
            setOpen({ kind: 'clear' })
          }}
        >
          {t('settings.clear')}
        </Button>
      </section>

      <section className="mt-10">
        <h2 className="text-xl font-bold">{t('settings.install')}</h2>
        <p className="mt-1 text-muted">{t('settings.installText')}</p>
      </section>

      {open?.kind === 'edit' && <HouseholdDialog initial={open.profile} onClose={close} />}
      {open?.kind === 'delete' && (
        <Dialog title={t('action.deleteTitle', { name: open.profile.name })} onClose={close}>
          <p>{t('settings.deleteText')}</p>
          <div className="mt-6 flex gap-3">
            <Button
              look="primary"
              onClick={() => {
                save(removeProfile(storage, open.profile.id), close)
              }}
            >
              {t('action.delete')}
            </Button>
            <Button onClick={close}>{t('action.cancel')}</Button>
          </div>
        </Dialog>
      )}
      {open?.kind === 'clear' && (
        <Dialog title={t('settings.clearTitle')} onClose={close}>
          <p>{t('settings.clearText')}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button
              look="primary"
              onClick={() => {
                const clear = async () => {
                  await storage.clear()
                  await ensureStarter(storage, { ingredients: builtInIngredients, recipes: builtInRecipes })
                }
                save(clear(), () => {
                  close()
                  go('/plan')
                })
              }}
            >
              {t('settings.clearConfirm')}
            </Button>
            <Button onClick={close}>{t('action.cancel')}</Button>
          </div>
        </Dialog>
      )}
    </div>
  )
}

const HouseholdDialog = ({ initial, onClose }: { initial: Profile; onClose: () => void }) => {
  const [profile, setProfile] = useState(initial)
  const [budget, setBudget] = useState(moneyInput(initial.budget))
  const [dislikes, setDislikes] = useState(initial.dislikes.join(', '))
  const [error, setError] = useState<string | null>(null)
  const { failed, save } = useSave()
  const set = (part: Partial<Profile>) => {
    setProfile({ ...profile, ...part })
  }
  return (
    <Dialog title={initial.name} onClose={onClose}>
      <form
        noValidate
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault()
          const cents = parseMoney(budget)
          const name = profile.name.trim()
          if (!name) setError(t('error.name'))
          else if (cents === null) setError(t('error.money'))
          else save(storage.profiles.put({ ...profile, name, budget: cents, dislikes: parseDislikes(dislikes) }), onClose)
        }}
      >
        <TextField
          label={t('period.name')}
          value={profile.name}
          maxLength={60}
          onText={(name) => {
            set({ name })
          }}
        />
        <Stepper
          label={t('period.persons')}
          value={profile.persons}
          onValue={(persons) => {
            set({ persons })
          }}
        />
        <TextField label={t('household.budget')} inputMode="decimal" value={budget} onText={setBudget} />
        <FoodFields profile={profile} dislikes={dislikes} onProfile={set} onDislikes={setDislikes} />
        {error && <ErrorText>{error}</ErrorText>}
        {failed && <ErrorText>{t('app.saveError')}</ErrorText>}
        <Button type="submit" look="primary">
          {t('action.save')}
        </Button>
      </form>
    </Dialog>
  )
}
