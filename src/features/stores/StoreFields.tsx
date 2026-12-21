import { newId } from '../../data/actions'
import type { Chain, Store } from '../../domain/types'
import { t } from '../../i18n'
import { builtInChains } from '../../seed'
import { SelectField, TextField } from '../../ui/controls'
import type { StoreEntry } from './storeLabel'

const OTHER = 'other'
const CHAIN_OPTIONS = [
  ...builtInChains.map((c) => ({ value: c.id, label: c.name })),
  { value: OTHER, label: t('stores.otherChain') },
]

export interface StoreDraft {
  chain: string
  chainName: string
  branch: string
}

const isBuiltIn = (chainId: string) => builtInChains.some((c) => c.id === chainId)

export const storeDraft = (entry: StoreEntry | null): StoreDraft => ({
  chain: !entry ? (builtInChains[0]?.id ?? OTHER) : isBuiltIn(entry.store.chainId) ? entry.store.chainId : OTHER,
  chainName: entry && !isBuiltIn(entry.store.chainId) ? (entry.chain?.name ?? '') : '',
  branch: entry?.store.name ?? '',
})

export const fromStoreDraft = (
  { chain, chainName, branch }: StoreDraft,
  entry: StoreEntry | null,
): { store: Store; ownChain: Chain | null } | { error: string } => {
  const isOther = chain === OTHER
  if (isOther && !chainName.trim()) return { error: t('error.chainName') }
  if (!isOther && !branch.trim()) return { error: t('error.branch') }
  const ownChain = isOther
    ? { id: entry && !isBuiltIn(entry.store.chainId) ? entry.store.chainId : newId(), name: chainName.trim() }
    : null
  return { store: { id: entry?.store.id ?? newId(), chainId: ownChain?.id ?? chain, name: branch.trim() }, ownChain }
}

export const StoreFields = ({ draft, onDraft }: { draft: StoreDraft; onDraft: (draft: StoreDraft) => void }) => {
  const isOther = draft.chain === OTHER
  return (
    <>
      <SelectField
        label={t('stores.chain')}
        value={draft.chain}
        options={CHAIN_OPTIONS}
        onValue={(chain) => {
          onDraft({ ...draft, chain })
        }}
      />
      {isOther && (
        <TextField
          label={t('stores.chainName')}
          value={draft.chainName}
          maxLength={60}
          onText={(chainName) => {
            onDraft({ ...draft, chainName })
          }}
        />
      )}
      <TextField
        label={t(isOther ? 'stores.branchOptional' : 'stores.branch')}
        value={draft.branch}
        maxLength={60}
        onText={(branch) => {
          onDraft({ ...draft, branch })
        }}
      />
    </>
  )
}
