import { useState } from 'react'
import { activePlan } from '../../data/actions'
import { byId } from '../../domain/demand'
import type { Ingredient } from '../../domain/types'
import { t } from '../../i18n'
import { Button, buttonClass, Dialog, ErrorText, Ready, TextField } from '../../ui/controls'
import { amountInput, formatAmount, parseAmount } from '../../ui/format'
import { IngredientPicker } from '../../ui/ItemsEditor'
import { loadIngredients, storage, useSave, useWatch } from '../../ui/storage'

const load = async () => {
  const ingredients = await loadIngredients()
  const profileId = (await activePlan(storage))?.profileId ?? (await storage.profiles.list())[0]?.id
  const known = byId(ingredients)
  const items = (profileId ? await storage.stock.listByProfile(profileId) : [])
    .flatMap(({ ingredientId, amount }) => {
      const ingredient = known.get(ingredientId)
      return ingredient ? [{ ingredient, amount }] : []
    })
    .sort((a, b) => a.ingredient.name.localeCompare(b.ingredient.name, 'de'))
  return { profileId, ingredients, items }
}

export const StockPage = () => {
  const [open, setOpen] = useState<'add' | { ingredient: Ingredient; amount: number | null } | null>(null)
  const close = () => {
    setOpen(null)
  }
  return (
    <div className="max-w-xl">
      <h1 className="text-3xl font-bold">{t('stock.title')}</h1>
      <Ready of={useWatch(load)}>
        {({ profileId, ingredients, items }) =>
          profileId === undefined ? (
            <>
              <p className="mt-3 text-lg text-muted">{t('stock.noProfile')}</p>
              <a href="#/plan" className={`${buttonClass('primary')} mt-5`}>
                {t('stock.toPlan')}
              </a>
            </>
          ) : (
            <>
              <p className="mt-2 text-muted">{t(items.length === 0 ? 'stock.empty' : 'stock.text')}</p>
              <ul className="mt-3">
                {items.map((item) => (
                  <li key={item.ingredient.id} className="flex items-center gap-4 border-b border-line py-1">
                    <span className="flex-1">{item.ingredient.name}</span>
                    <span className="text-muted tabular-nums">{formatAmount(item.amount, item.ingredient.unit)}</span>
                    <Button
                      look="quiet"
                      aria-label={t('list.editOwn', { name: item.ingredient.name })}
                      onClick={() => {
                        setOpen(item)
                      }}
                    >
                      {t('action.edit')}
                    </Button>
                  </li>
                ))}
              </ul>
              <Button
                look="primary"
                className="mt-5"
                onClick={() => {
                  setOpen('add')
                }}
              >
                {t('stock.add')}
              </Button>
              {open === 'add' && (
                <Dialog title={t('stock.add')} onClose={close}>
                  <IngredientPicker
                    ingredients={ingredients.filter((i) => !i.alwaysAvailable)}
                    exclude={items.map((i) => i.ingredient.id)}
                    onPick={(ingredient) => {
                      setOpen({ ingredient, amount: null })
                    }}
                  />
                </Dialog>
              )}
              {open && open !== 'add' && (
                <AmountDialog
                  key={open.ingredient.id}
                  profileId={profileId}
                  ingredient={open.ingredient}
                  amount={open.amount}
                  onClose={close}
                />
              )}
            </>
          )
        }
      </Ready>
    </div>
  )
}

const AmountDialog = ({
  profileId,
  ingredient,
  amount,
  onClose,
}: {
  profileId: string
  ingredient: Ingredient
  amount: number | null
  onClose: () => void
}) => {
  const [text, setText] = useState(amountInput(amount))
  const [error, setError] = useState(false)
  const { failed, save } = useSave()
  return (
    <Dialog title={ingredient.name} onClose={onClose}>
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          const value = parseAmount(text)
          setError(!value)
          if (value) save(storage.stock.put({ profileId, ingredientId: ingredient.id, amount: value }), onClose)
        }}
      >
        <TextField
          label={t('stock.amount', { unit: t(`unit.${ingredient.unit}`) })}
          inputMode="decimal"
          value={text}
          onText={setText}
        />
        {error && <ErrorText>{t('error.amount', { name: ingredient.name })}</ErrorText>}
        {failed && <ErrorText>{t('app.saveError')}</ErrorText>}
        <div className="flex gap-3">
          <Button type="submit" look="primary">
            {t('action.save')}
          </Button>
          {amount !== null && (
            <Button
              look="warn"
              onClick={() => {
                save(storage.stock.remove([profileId, ingredient.id]), onClose)
              }}
            >
              {t('action.remove', { name: ingredient.name })}
            </Button>
          )}
        </div>
      </form>
    </Dialog>
  )
}
