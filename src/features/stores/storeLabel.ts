import type { Chain, Store } from '../../domain/types'
import { t } from '../../i18n'
import { builtInChains } from '../../seed'
import { storage } from '../../ui/storage'

export interface StoreEntry {
  store: Store
  chain: Chain | undefined
  label: string
}

export const loadStores = async (): Promise<StoreEntry[]> => {
  const chains = [...builtInChains, ...(await storage.chains.list())]
  return (await storage.stores.list())
    .map((store) => {
      const chain = chains.find((c) => c.id === store.chainId)
      const name = chain?.name ?? ''
      return { store, chain, label: store.name ? t('stores.label', { chain: name, branch: store.name }) : name }
    })
    .sort((a, b) => a.label.localeCompare(b.label, 'de'))
}
