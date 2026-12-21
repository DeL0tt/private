import { useState } from 'react'
import type { ById } from '../domain/demand'
import type { Ingredient, RecipeItem } from '../domain/types'
import { t } from '../i18n'
import { Button, fieldClass, TextField } from './controls'
import { amountInput, parseAmount } from './format'

/** Zutatenzeile während der Eingabe, die Menge bleibt bis zum Speichern Text. */
export interface DraftItem {
  ingredientId: string
  amount: string
}

export const toDraft = (items: readonly RecipeItem[]): DraftItem[] =>
  items.map((i) => ({ ingredientId: i.ingredientId, amount: amountInput(i.amount) }))

/** Prüft die Eingaben. Leer ist nur erlaubt, wenn die Zutat immer da ist. */
export const fromDraft = (
  draft: readonly DraftItem[],
  ingredients: ById<Ingredient>,
): { items: RecipeItem[] } | { error: string } => {
  const items: RecipeItem[] = []
  for (const { ingredientId, amount } of draft) {
    const ingredient = ingredients.get(ingredientId)
    const value = parseAmount(amount)
    if (amount.trim() === '' && ingredient?.alwaysAvailable) items.push({ ingredientId, amount: null })
    else if (value) items.push({ ingredientId, amount: value })
    else return { error: t('error.amount', { name: ingredient?.name ?? '' }) }
  }
  return { items }
}

export const IngredientPicker = ({
  ingredients,
  exclude,
  onPick,
}: {
  ingredients: readonly Ingredient[]
  exclude: readonly string[]
  onPick: (ingredient: Ingredient) => void
}) => {
  const [query, setQuery] = useState('')
  const wanted = query.trim().toLocaleLowerCase('de')
  const found = ingredients
    .filter((i) => !exclude.includes(i.id) && i.name.toLocaleLowerCase('de').includes(wanted))
    .sort((a, b) => a.name.localeCompare(b.name, 'de'))
  return (
    <div>
      <TextField
        label={t('items.search')}
        type="search"
        autoComplete="off"
        value={query}
        onText={setQuery}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return
          // Enter soll nicht das umgebende Formular abschicken.
          e.preventDefault()
          if (found.length === 1 && found[0]) onPick(found[0])
        }}
      />
      {found.length === 0 ? (
        <p className="mt-2 text-muted">{t('items.none')}</p>
      ) : (
        <ul className="mt-2 max-h-56 overflow-y-auto border-y border-line">
          {found.map((i) => (
            <li key={i.id}>
              <button
                type="button"
                className="min-h-11 w-full border-b border-line px-2 text-left -outline-offset-2"
                onClick={() => {
                  onPick(i)
                }}
              >
                {i.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export const ItemsEditor = ({
  draft,
  ingredients,
  onChange,
}: {
  draft: DraftItem[]
  ingredients: ById<Ingredient>
  onChange: (draft: DraftItem[]) => void
}) => {
  const [adding, setAdding] = useState(false)
  return (
    <div>
      <ul>
        {draft.map((item) => {
          const ingredient = ingredients.get(item.ingredientId)
          if (!ingredient) return null
          const unit = t(`unit.${ingredient.unit}`)
          return (
            <li key={item.ingredientId} className="border-b border-line py-2">
              <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1">{ingredient.name}</span>
                <span className="w-20 shrink-0">
                  <input
                    inputMode="decimal"
                    aria-label={t('items.amount', { name: ingredient.name, unit })}
                    className={`${fieldClass} text-right`}
                    value={item.amount}
                    onChange={(e) => {
                      onChange(draft.map((d) => (d === item ? { ...d, amount: e.target.value } : d)))
                    }}
                  />
                </span>
                <span className="w-11 text-muted">{unit}</span>
                <Button
                  look="quiet"
                  aria-label={t('action.remove', { name: ingredient.name })}
                  className="text-xl no-underline!"
                  onClick={() => {
                    onChange(draft.filter((d) => d !== item))
                  }}
                >
                  ×
                </Button>
              </div>
              {ingredient.alwaysAvailable && item.amount === '' && (
                <p className="text-sm text-muted">{t('items.toTaste')}</p>
              )}
            </li>
          )
        })}
      </ul>
      <div className="mt-3">
        {adding ? (
          <IngredientPicker
            ingredients={[...ingredients.values()]}
            exclude={draft.map((d) => d.ingredientId)}
            onPick={({ id }) => {
              onChange([...draft, { ingredientId: id, amount: '' }])
              setAdding(false)
            }}
          />
        ) : (
          <Button
            onClick={() => {
              setAdding(true)
            }}
          >
            {t('items.add')}
          </Button>
        )}
      </div>
    </div>
  )
}
