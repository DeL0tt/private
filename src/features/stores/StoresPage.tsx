import { useState } from 'react'
import { activeProfile, forgetReceipts, removeStore, saveStore } from '../../data/actions'
import { learnedFactor } from '../../domain/learning'
import { t } from '../../i18n'
import { Button, buttonClass, Dialog, ErrorText, Ready } from '../../ui/controls'
import { storage, useSave, useWatch } from '../../ui/storage'
import { learnedText } from './learnedText'
import { fromStoreDraft, storeDraft, StoreFields } from './StoreFields'
import { loadStores, type StoreEntry } from './storeLabel'

const load = async () => ({
  stores: await Promise.all(
    (await loadStores()).map(async (entry) => ({
      ...entry,
      learned: learnedText(learnedFactor(await storage.receipts.listByStore(entry.store.id))),
    })),
  ),
  profile: await activeProfile(storage),
})

type Open = { kind: 'edit'; entry: StoreEntry | null } | { kind: 'delete' | 'forget'; entry: StoreEntry }

export const StoresPage = () => {
  const [open, setOpen] = useState<Open | null>(null)
  const { failed, save } = useSave()
  const close = () => {
    setOpen(null)
  }
  return (
    <div className="max-w-2xl">
      <a href="#/list" className={`${buttonClass('quiet')} -ml-2`}>
        {t('list.title')}
      </a>
      <h1 className="text-3xl font-bold">{t('stores.title')}</h1>
      {failed && <ErrorText>{t('app.saveError')}</ErrorText>}
      <Ready of={useWatch(load)}>
        {({ stores, profile }) => (
          <>
            <p className="mt-2 text-muted">{t(stores.length === 0 ? 'stores.empty' : 'stores.text')}</p>
            <ul className="mt-3">
              {stores.map((entry) => (
                <li key={entry.store.id} className="border-b border-line py-3">
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="font-semibold">{entry.label}</h2>
                    {profile?.homeStoreId === entry.store.id ? (
                      <span className="font-medium text-rim">{t('stores.home')}</span>
                    ) : (
                      profile && (
                        <Button
                          onClick={() => {
                            save(storage.profiles.put({ ...profile, homeStoreId: entry.store.id }))
                          }}
                        >
                          {t('stores.makeHome')}
                        </Button>
                      )
                    )}
                  </div>
                  {entry.learned && <p className="text-muted">{entry.learned}</p>}
                  <div className="-ml-2 flex flex-wrap gap-x-3">
                    <Button
                      look="quiet"
                      onClick={() => {
                        setOpen({ kind: 'edit', entry })
                      }}
                    >
                      {t('action.edit')}
                    </Button>
                    {entry.learned && (
                      <Button
                        look="quiet"
                        onClick={() => {
                          setOpen({ kind: 'forget', entry })
                        }}
                      >
                        {t('learned.reset')}
                      </Button>
                    )}
                    <Button
                      look="warn"
                      onClick={() => {
                        setOpen({ kind: 'delete', entry })
                      }}
                    >
                      {t('action.delete')}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </Ready>
      <Button
        look="primary"
        className="mt-5"
        onClick={() => {
          setOpen({ kind: 'edit', entry: null })
        }}
      >
        {t('stores.new')}
      </Button>
      {open?.kind === 'edit' && <StoreDialog entry={open.entry} onClose={close} />}
      {(open?.kind === 'delete' || open?.kind === 'forget') && (
        <Dialog
          title={t(open.kind === 'delete' ? 'action.deleteTitle' : 'learned.resetTitle', { name: open.entry.label })}
          onClose={close}
        >
          <p>{t(open.kind === 'delete' ? 'stores.deleteText' : 'learned.resetText')}</p>
          <div className="mt-6 flex gap-3">
            <Button
              look="primary"
              onClick={() => {
                const remove = open.kind === 'delete' ? removeStore : forgetReceipts
                save(remove(storage, open.entry.store.id))
                close()
              }}
            >
              {t(open.kind === 'delete' ? 'action.delete' : 'learned.reset')}
            </Button>
            <Button onClick={close}>{t('action.cancel')}</Button>
          </div>
        </Dialog>
      )}
    </div>
  )
}

const StoreDialog = ({ entry, onClose }: { entry: StoreEntry | null; onClose: () => void }) => {
  const [draft, setDraft] = useState(() => storeDraft(entry))
  const [error, setError] = useState<string | null>(null)
  const { failed, save } = useSave()
  return (
    <Dialog title={entry?.label ?? t('stores.new')} onClose={onClose}>
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          const result = fromStoreDraft(draft, entry)
          if ('error' in result) setError(result.error)
          else save(saveStore(storage, result.store, result.ownChain), onClose)
        }}
      >
        <StoreFields draft={draft} onDraft={setDraft} />
        {error && <ErrorText>{error}</ErrorText>}
        {failed && <ErrorText>{t('app.saveError')}</ErrorText>}
        <Button type="submit" look="primary">
          {t('action.save')}
        </Button>
      </form>
    </Dialog>
  )
}
