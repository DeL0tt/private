import { useState } from 'react'
import { forgetReceipts, newId, removeStore, saveStore } from '../../data/actions'
import { learnedFactor } from '../../domain/learning'
import type { Chain } from '../../domain/types'
import { t } from '../../i18n'
import { builtInChains } from '../../seed'
import { Button, buttonClass, Dialog, ErrorText, Ready, SelectField, TextField } from '../../ui/controls'
import { storage, useSave, useWatch } from '../../ui/storage'
import { learnedText } from './learnedText'
import { loadStores, type StoreEntry } from './storeLabel'

const load = async () => ({
  stores: await Promise.all(
    (await loadStores()).map(async (entry) => ({
      ...entry,
      learned: learnedText(learnedFactor(await storage.receipts.listByStore(entry.store.id))),
    })),
  ),
  /** Bis zur Einrichtung in Etappe 5 gibt es genau ein aktives Profil. */
  profile: (await storage.profiles.list())[0],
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

const OTHER = 'other'
const CHAIN_OPTIONS = [
  ...builtInChains.map((c) => ({ value: c.id, label: c.name })),
  { value: OTHER, label: t('stores.otherChain') },
]

const StoreDialog = ({ entry, onClose }: { entry: StoreEntry | null; onClose: () => void }) => {
  const known = !entry || builtInChains.some((c) => c.id === entry.store.chainId)
  const [chainId, setChainId] = useState(entry ? (known ? entry.store.chainId : OTHER) : (builtInChains[0]?.id ?? OTHER))
  const [chainName, setChainName] = useState(known ? '' : (entry?.chain?.name ?? ''))
  const [branch, setBranch] = useState(entry?.store.name ?? '')
  const [error, setError] = useState<string | null>(null)
  const { failed, save } = useSave()
  const isOther = chainId === OTHER
  return (
    <Dialog title={entry?.label ?? t('stores.new')} onClose={onClose}>
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (isOther && !chainName.trim()) setError(t('error.chainName'))
          else if (!isOther && !branch.trim()) setError(t('error.branch'))
          else {
            const own: Chain | null = isOther
              ? {
                  id: known || !entry ? newId() : entry.store.chainId,
                  name: chainName.trim(),
                }
              : null
            const store = { id: entry?.store.id ?? newId(), chainId: own?.id ?? chainId, name: branch.trim() }
            save(saveStore(storage, store, own), onClose)
          }
        }}
      >
        <SelectField label={t('stores.chain')} value={chainId} options={CHAIN_OPTIONS} onValue={setChainId} />
        {isOther && (
          <TextField label={t('stores.chainName')} value={chainName} maxLength={60} onText={setChainName} />
        )}
        <TextField
          label={t(isOther ? 'stores.branchOptional' : 'stores.branch')}
          value={branch}
          maxLength={60}
          onText={setBranch}
        />
        {error && <ErrorText>{error}</ErrorText>}
        {failed && <ErrorText>{t('app.saveError')}</ErrorText>}
        <Button type="submit" look="primary">
          {t('action.save')}
        </Button>
      </form>
    </Dialog>
  )
}
