import { useCallback, useState } from 'react'
import { activePlan, addOwnPrice } from '../../data/actions'
import { newestPrice } from '../../domain/prices'
import type { Ingredient, OwnPrice } from '../../domain/types'
import { t } from '../../i18n'
import { Button, buttonClass, ErrorText, Ready, SelectField, TextField } from '../../ui/controls'
import { formatAmount, formatDate, formatMoney, parseMoney } from '../../ui/format'
import { storage, useSave, useWatch } from '../../ui/storage'
import { loadStores, type StoreEntry } from '../stores/storeLabel'

const load = async (ingredientId: string) => {
  const plan = await activePlan(storage)
  const profile = plan ? await storage.profiles.get(plan.profileId) : (await storage.profiles.list())[0]
  return {
    stores: await loadStores(),
    prices: (await storage.prices.listByIngredient(ingredientId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    usualStore: plan?.storeId ?? profile?.homeStoreId ?? null,
  }
}

/** Freiwillige eigene Preise samt Verlauf. Es gilt je Markt der neueste. */
export const OwnPrices = ({ ingredient }: { ingredient: Ingredient }) => (
  <section className="mt-10 max-w-xl border-t border-line pt-6">
    <h2 className="text-xl font-bold">{t('ownPrice.title')}</h2>
    <p className="mt-1 text-muted">{t('ownPrice.text')}</p>
    <Ready of={useWatch(useCallback(() => load(ingredient.id), [ingredient.id]))}>
      {({ stores, prices, usualStore }) =>
        stores.length === 0 ? (
          <a href="#/stores" className={`${buttonClass('plain')} mt-3`}>
            {t('stores.new')}
          </a>
        ) : (
          <>
            <PriceForm ingredient={ingredient} stores={stores} usualStore={usualStore} />
            <History ingredient={ingredient} stores={stores} prices={prices} />
          </>
        )
      }
    </Ready>
  </section>
)

const PriceForm = ({
  ingredient,
  stores,
  usualStore,
}: {
  ingredient: Ingredient
  stores: StoreEntry[]
  usualStore: string | null
}) => {
  const [storeId, setStoreId] = useState(
    () => stores.find((s) => s.store.id === usualStore)?.store.id ?? stores[0]?.store.id ?? '',
  )
  const [text, setText] = useState('')
  const [error, setError] = useState(false)
  const { failed, save } = useSave()
  return (
    <form
      noValidate
      className="mt-4 space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        const cents = parseMoney(text)
        setError(!cents)
        if (cents) {
          save(addOwnPrice(storage, ingredient, storeId, cents, new Date()), () => {
            setText('')
          })
        }
      }}
    >
      <SelectField
        label={t('list.store')}
        value={storeId}
        options={stores.map(({ store, label }) => ({ value: store.id, label }))}
        onValue={setStoreId}
      />
      <TextField
        label={t('ownPrice.price', { size: formatAmount(ingredient.packSize, ingredient.unit) })}
        inputMode="decimal"
        value={text}
        onText={setText}
      />
      {error && <ErrorText>{t('error.price')}</ErrorText>}
      {failed && <ErrorText>{t('app.saveError')}</ErrorText>}
      <Button type="submit">{t('ownPrice.save')}</Button>
    </form>
  )
}

const History = ({
  ingredient,
  stores,
  prices,
}: {
  ingredient: Ingredient
  stores: StoreEntry[]
  prices: OwnPrice[]
}) => {
  const { failed, save } = useSave()
  return (
    <>
      <ul className="mt-4">
        {prices.map((price) => {
          const valid = newestPrice(prices, ingredient.id, price.storeId) === price
          const amount = formatMoney(price.cents)
          return (
            <li key={price.id} className="flex items-center justify-between gap-3 border-b border-line py-1">
              <span className={valid ? '' : 'text-muted'}>
                {t('ownPrice.entry', { price: amount, size: formatAmount(price.packSize, ingredient.unit) })}
                <span className="block text-sm text-muted">
                  {t(valid ? 'ownPrice.valid' : 'ownPrice.old', {
                    store: stores.find((s) => s.store.id === price.storeId)?.label ?? '',
                    date: formatDate(price.date),
                  })}
                </span>
              </span>
              <Button
                look="quiet"
                aria-label={t('action.remove', { name: amount })}
                onClick={() => {
                  save(storage.prices.remove(price.id))
                }}
              >
                {t('action.delete')}
              </Button>
            </li>
          )
        })}
      </ul>
      {failed && <ErrorText>{t('app.saveError')}</ErrorText>}
    </>
  )
}
