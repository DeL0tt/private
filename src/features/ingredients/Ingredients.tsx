import { useCallback, useState } from 'react'
import { ingredientUsedIn, inStock, newId, removeIngredient, swapEverywhere } from '../../data/actions'
import { byId } from '../../domain/demand'
import { ALLERGENS, DEPARTMENTS, type Ingredient, type Origin, type Unit } from '../../domain/types'
import { t } from '../../i18n'
import { Button, buttonClass, Check, Dialog, ErrorText, NotFound, Ready, SelectField, TextField } from '../../ui/controls'
import { amountInput, formatAmount, moneyInput, parseAmount, parseMoney } from '../../ui/format'
import { go } from '../../ui/router'
import { loadIngredients, storage, useSave, useWatch } from '../../ui/storage'
import { SwapForm } from '../../ui/SwapForm'
import { OwnPrices } from './OwnPrices'

export const IngredientsPage = () => {
  const loaded = useWatch(loadIngredients)
  const [query, setQuery] = useState('')
  return (
    <div className="max-w-2xl">
      <h1 className="text-3xl font-bold">{t('ingredients.title')}</h1>
      <a href="#/ingredients/new" className={`${buttonClass('primary')} mt-4 mb-5`}>
        {t('ingredients.new')}
      </a>
      <TextField label={t('ingredients.search')} type="search" autoComplete="off" value={query} onText={setQuery} />
      <Ready of={loaded}>
        {(all) => {
          const found = all.filter((i) => i.name.toLocaleLowerCase('de').includes(query.trim().toLocaleLowerCase('de')))
          if (found.length === 0) return <p className="mt-4 text-muted">{t('ingredients.none')}</p>
          return DEPARTMENTS.map((department) => {
            const items = found.filter((i) => i.department === department)
            return (
              items.length > 0 && (
                <section key={department} className="mt-6">
                  <h2 className="text-lg font-bold">{t(`department.${department}`)}</h2>
                  <ul>
                    {items.map((i) => (
                      <li key={i.id}>
                        <a
                          href={`#/ingredients/${i.id}`}
                          className="flex min-h-12 items-center justify-between gap-4 border-b border-line py-2"
                        >
                          <span>{i.name}</span>
                          <span className="shrink-0 text-muted">{formatAmount(i.packSize, i.unit)}</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </section>
              )
            )
          })
        }}
      </Ready>
    </div>
  )
}

const load = async (id: string) => ({
  all: await loadIngredients(),
  usedIn: await ingredientUsedIn(storage, id),
  stocked: await inStock(storage, id),
})

export const IngredientPage = ({ id }: { id: string }) => (
  <Ready of={useWatch(useCallback(() => load(id), [id]))}>
    {({ all, usedIn, stocked }) => {
      const ingredient = all.find((i) => i.id === id)
      return ingredient || id === 'new' ? (
        <>
          <IngredientForm ingredient={ingredient ?? null} all={all} usedIn={usedIn} stocked={stocked} />
          {ingredient && !ingredient.alwaysAvailable && <OwnPrices ingredient={ingredient} />}
        </>
      ) : (
        <NotFound back="/ingredients" label={t('ingredients.title')} />
      )
    }}
  </Ready>
)

const UNITS = (['g', 'ml', 'piece'] as const satisfies Unit[]).map((value) => ({ value, label: t(`unit.${value}`) }))
const ORIGINS = (['plant', 'animalProduct', 'fish', 'meat'] as const satisfies Origin[]).map((value) => ({
  value,
  label: t(`origin.${value}`),
}))
const DEPARTMENT_OPTIONS = DEPARTMENTS.map((value) => ({ value, label: t(`department.${value}`) }))

const BLANK: Ingredient = {
  id: '',
  name: '',
  unit: 'g',
  packSize: 500,
  department: 'produce',
  storable: false,
  alwaysAvailable: false,
  estimatedPrice: null,
  origin: 'plant',
  allergens: null,
}

const IngredientForm = ({
  ingredient,
  all,
  usedIn,
  stocked,
}: {
  ingredient: Ingredient | null
  all: Ingredient[]
  usedIn: string[]
  stocked: boolean
}) => {
  const [values, setValues] = useState(ingredient ?? BLANK)
  const [packSize, setPackSize] = useState(amountInput(values.packSize))
  const [price, setPrice] = useState(moneyInput(values.estimatedPrice))
  const [error, setError] = useState<string | null>(null)
  const [swapping, setSwapping] = useState(false)
  const { failed, save } = useSave()
  const set = (part: Partial<Ingredient>) => {
    setValues({ ...values, ...part })
  }
  const backToList = () => {
    go('/ingredients')
  }

  const submit = () => {
    const name = values.name.trim()
    const size = parseAmount(packSize)
    const cents = price.trim() === '' ? null : parseMoney(price)
    const taken = all.some(
      (i) => i.id !== values.id && i.name.toLocaleLowerCase('de') === name.toLocaleLowerCase('de'),
    )
    if (!name) setError(t('error.name'))
    else if (taken) setError(t('error.nameTaken'))
    else if (!size) setError(t('error.pack'))
    else if (cents === null && price.trim() !== '') setError(t('error.money'))
    else {
      const { packLabel, ...rest } = values
      save(
        storage.ingredients.put({
          ...rest,
          ...(packLabel?.trim() ? { packLabel: packLabel.trim() } : {}),
          id: ingredient?.id ?? newId(),
          name,
          packSize: size,
          estimatedPrice: cents,
        }),
        backToList,
      )
    }
  }

  return (
    <>
    <form
      noValidate
      className="max-w-xl space-y-5"
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      <h1 className="text-3xl font-bold">{t(ingredient ? 'ingredients.editTitle' : 'ingredients.new')}</h1>
      <TextField
        label={t('ingredients.name')}
        value={values.name}
        maxLength={60}
        onText={(name) => {
          set({ name })
        }}
      />
      <div>
        <SelectField
          label={t('ingredients.unit')}
          value={values.unit}
          options={UNITS}
          disabled={usedIn.length > 0 || stocked}
          onValue={(unit) => {
            set({ unit })
          }}
        />
        {(usedIn.length > 0 || stocked) && <p className="mt-1 text-sm text-muted">{t('ingredients.unitLocked')}</p>}
      </div>
      <TextField
        label={t('ingredients.packSize', { unit: t(`unit.${values.unit}`) })}
        inputMode="decimal"
        value={packSize}
        onText={setPackSize}
      />
      <TextField
        label={t('ingredients.packLabel')}
        value={values.packLabel ?? ''}
        maxLength={30}
        onText={(packLabel) => {
          set({ packLabel })
        }}
      />
      <TextField
        label={t('ingredients.price')}
        hint={t('ingredients.priceHint')}
        inputMode="decimal"
        value={price}
        onText={setPrice}
      />
      <SelectField
        label={t('ingredients.department')}
        value={values.department}
        options={DEPARTMENT_OPTIONS}
        onValue={(department) => {
          set({ department })
        }}
      />
      <SelectField
        label={t('ingredients.origin')}
        value={values.origin}
        options={ORIGINS}
        onValue={(origin) => {
          set({ origin })
        }}
      />
      <div>
        <Check
          checked={values.storable}
          onChecked={(storable) => {
            set({ storable })
          }}
        >
          {t('ingredients.storable')}
        </Check>
        <Check
          checked={values.alwaysAvailable}
          onChecked={(alwaysAvailable) => {
            set({ alwaysAvailable })
          }}
        >
          {t('ingredients.always')}
        </Check>
      </div>
      <fieldset>
        <legend className="font-medium">{t('ingredients.allergens')}</legend>
        <Check
          checked={values.allergens !== null}
          onChecked={(known) => {
            set({ allergens: known ? [] : null })
          }}
        >
          {t('ingredients.allergensKnown')}
        </Check>
        {values.allergens !== null && (
          <div className="grid grid-cols-2 gap-x-4 border-t border-line pt-2">
            {ALLERGENS.map((allergen) => (
              <Check
                key={allergen}
                checked={values.allergens?.includes(allergen) ?? false}
                onChecked={(on) => {
                  set({ allergens: ALLERGENS.filter((a) => (a === allergen ? on : values.allergens?.includes(a))) })
                }}
              >
                {t(`allergen.${allergen}`)}
              </Check>
            ))}
          </div>
        )}
      </fieldset>
      {error && <ErrorText>{error}</ErrorText>}
      {failed && <ErrorText>{t('app.saveError')}</ErrorText>}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" look="primary">
          {t('action.save')}
        </Button>
        <a href="#/ingredients" className={buttonClass('plain')}>
          {t('action.cancel')}
        </a>
        {ingredient && usedIn.length > 0 && (
          <Button
            onClick={() => {
              setSwapping(true)
            }}
          >
            {t('swap.everywhere')}
          </Button>
        )}
        {ingredient && usedIn.length === 0 && !stocked && (
          <Button
            look="warn"
            onClick={() => {
              save(removeIngredient(storage, ingredient.id), backToList)
            }}
          >
            {t('action.delete')}
          </Button>
        )}
      </div>
      {ingredient && usedIn.length === 0 && stocked && (
        <p className="text-sm text-muted">{t('ingredients.inStock')}</p>
      )}
      {ingredient && usedIn.length > 0 && (
        <p className="text-sm text-muted">{t('recipes.inUse', { names: [...new Set(usedIn)].join(', ') })}</p>
      )}
    </form>
      {ingredient && swapping && (
        <Dialog
          title={t('swap.title', { name: ingredient.name })}
          onClose={() => {
            setSwapping(false)
          }}
        >
          <SwapForm
            from={ingredient}
            amount={ingredient.packSize}
            ingredients={byId(all)}
            hint={t('swap.everywhereHint')}
            confirm={t('swap.everywhere')}
            onSwap={(swap) => {
              save(swapEverywhere(storage, swap), backToList)
            }}
          />
        </Dialog>
      )}
    </>
  )
}
