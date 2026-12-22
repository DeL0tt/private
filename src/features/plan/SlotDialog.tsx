import { useState } from 'react'
import { newId, updatePlan } from '../../data/actions'
import type { PlanView } from '../../data/loadPlan'
import { checkItems, MAX_LEFTOVER_DAYS, missingEquipment } from '../../domain/checks'
import { compareSlots, daysBetween, slotKey, slotsInRange } from '../../domain/dates'
import { scaleItems } from '../../domain/demand'
import {
  assignedPortions,
  clearSlot,
  cookInSlot,
  eatBatchInSlot,
  leftoversFor,
  setCookedPortions,
  setEntry,
  swapInBatch,
} from '../../domain/planEdit'
import type { CookBatch, Plan, Recipe, RecipeItem, SlotRef } from '../../domain/types'
import { t, tn } from '../../i18n'
import { Button, buttonClass, Check, Dialog, ErrorText, Stepper, TextField } from '../../ui/controls'
import { formatAmount, formatWeekday } from '../../ui/format'
import { equipmentText, foodIssueText, Issues } from '../../ui/issues'
import { fromDraft, ItemsEditor, toDraft } from '../../ui/ItemsEditor'
import { storage, useSave } from '../../ui/storage'
import { SwapForm } from '../../ui/SwapForm'
import { slotInfo } from './slotInfo'

interface Props {
  view: PlanView
  slot: SlotRef
  onClose: () => void
}
type Change = (change: (plan: Plan) => Plan, then?: () => void) => void

const slotTitle = (slot: SlotRef) =>
  t('slot.title', { day: formatWeekday(slot.date), meal: t(`meal.${slot.meal}`) })

/** Ein Feld im Plan. Jede Änderung wird sofort gespeichert. */
export const SlotDialog = ({ view, slot, onClose }: Props) => {
  const entry = view.plan.slots[slotKey(slot)]
  const [mode, setMode] = useState<'show' | 'pick' | 'simple' | { swap: string }>(entry ? 'show' : 'pick')
  const { failed, save } = useSave()
  const change: Change = (fn, then) => {
    save(updatePlan(storage, view.plan.id, fn), then)
  }
  const show = () => {
    setMode('show')
  }
  const batch = entry?.kind === 'batch' ? view.plan.batches.find((b) => b.id === entry.batchId) : undefined
  const recipe = batch && view.recipes.get(batch.recipeId)
  const swapFrom = typeof mode === 'object' ? view.ingredients.get(mode.swap) : undefined
  const swapAmount =
    recipe && batch && swapFrom
      ? scaleItems(recipe.items, recipe.portions, batch.portions).find((i) => i.ingredientId === swapFrom.id)?.amount
      : null

  return (
    <Dialog title={swapFrom ? t('swap.title', { name: swapFrom.name }) : slotTitle(slot)} onClose={onClose}>
      {failed && <ErrorText>{t('app.saveError')}</ErrorText>}
      {batch && swapFrom && swapAmount ? (
        <>
          <SwapForm
            from={swapFrom}
            amount={swapAmount}
            ingredients={view.ingredients}
            hint={t('swap.onlyHere')}
            confirm={t('swap.confirm')}
            onSwap={(swap) => {
              change((p) => swapInBatch(p, batch.id, swap), show)
            }}
          />
          <Button look="quiet" className="mt-4" onClick={show}>
            {t('action.back')}
          </Button>
        </>
      ) : mode === 'simple' ? (
        <SimpleMeal view={view} slot={slot} change={change} onClose={onClose} />
      ) : mode === 'pick' || !entry ? (
        <PickMeal
          view={view}
          slot={slot}
          change={change}
          onPicked={show}
          onSimple={() => {
            setMode('simple')
          }}
          onClose={onClose}
        />
      ) : (
        <>
          {batch && recipe && entry.kind === 'batch' ? (
            <BatchDetails
              view={view}
              slot={slot}
              batch={batch}
              recipe={recipe}
              portions={entry.portions}
              change={change}
              onSwap={(id) => {
                setMode({ swap: id })
              }}
            />
          ) : (
            <p className="text-lg font-semibold">{slotInfo(view, slot)?.name}</p>
          )}
          <Issues texts={slotInfo(view, slot)?.issues ?? []} />
          {slotInfo(view, slot)?.allergy && <p className="mt-2 text-sm text-muted">{t('issue.allergyBasis')}</p>}
          <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button look="primary" onClick={onClose}>
              {t('slot.done')}
            </Button>
            {entry.kind === 'simple' && (
              <Button
                onClick={() => {
                  setMode('simple')
                }}
              >
                {t('action.edit')}
              </Button>
            )}
            <Button
              onClick={() => {
                setMode('pick')
              }}
            >
              {t('slot.change')}
            </Button>
            <Button
              look="warn"
              onClick={() => {
                change((p) => clearSlot(p, slot), onClose)
              }}
            >
              {t('slot.clear')}
            </Button>
          </div>
        </>
      )}
    </Dialog>
  )
}

const optionClass = 'min-h-12 w-full border-b border-line px-1 py-2 text-left -outline-offset-2'

const PickMeal = ({
  view,
  slot,
  change,
  onPicked,
  onSimple,
  onClose,
}: Props & { change: Change; onPicked: () => void; onSimple: () => void }) => {
  const [query, setQuery] = useState('')
  const persons = view.profile.persons
  const leftovers = leftoversFor(view.plan, slot)
  const recipes = [...view.recipes.values()]
    .filter((r) => r.name.toLocaleLowerCase('de').includes(query.trim().toLocaleLowerCase('de')))
    .sort((a, b) => a.name.localeCompare(b.name, 'de'))
  return (
    <div className="space-y-6">
      {leftovers.length > 0 && (
        <section>
          <h3 className="font-semibold">{t('slot.leftovers')}</h3>
          <ul>
            {leftovers.map((batch) => (
              <li key={batch.id}>
                <button
                  type="button"
                  className={optionClass}
                  onClick={() => {
                    change((p) => eatBatchInSlot(p, slot, batch.id, persons), onPicked)
                  }}
                >
                  {t('slot.leftoverOption', {
                    name: view.recipes.get(batch.recipeId)?.name ?? t('issue.missingRecipe'),
                    date: formatWeekday(batch.cookedAt.date),
                  })}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section>
        <h3 className="font-semibold">{t('slot.pick')}</h3>
        {view.recipes.size > 5 && (
          <TextField label={t('slot.search')} type="search" autoComplete="off" value={query} onText={setQuery} />
        )}
        <ul>
          {recipes.map((recipe) => (
            <li key={recipe.id}>
              <button
                type="button"
                className={optionClass}
                onClick={() => {
                  change((p) => cookInSlot(p, slot, recipe.id, persons, newId()), onPicked)
                }}
              >
                {recipe.name}
                <Issues
                  texts={[
                    ...checkItems(recipe.items, view.profile, view.ingredients).map((i) =>
                      foodIssueText(i, view.ingredients),
                    ),
                    ...missingEquipment(recipe, view.profile).map(equipmentText),
                  ]}
                />
              </button>
            </li>
          ))}
        </ul>
        {recipes.length === 0 && <p className="mt-2 text-muted">{t('slot.noRecipes')}</p>}
        <a href="#/recipes/new" className={`${buttonClass('quiet')} -ml-1`}>
          {t('slot.newRecipe')}
        </a>
        {view.profile.allergies.length > 0 && <p className="text-sm text-muted">{t('issue.allergyBasis')}</p>}
      </section>
      <section>
        <h3 className="font-semibold">{t('slot.other')}</h3>
        <div className="mt-2 flex flex-wrap gap-3">
          <Button onClick={onSimple}>{t('slot.simple')}</Button>
          <Button
            onClick={() => {
              change((p) => setEntry(p, slot, { kind: 'out' }), onClose)
            }}
          >
            {t('plan.out')}
          </Button>
        </div>
      </section>
    </div>
  )
}

const SimpleMeal = ({ view, slot, change, onClose }: Props & { change: Change }) => {
  const entry = view.plan.slots[slotKey(slot)]
  const [name, setName] = useState(entry?.kind === 'simple' ? entry.name : '')
  const [draft, setDraft] = useState(() => toDraft(entry?.kind === 'simple' ? entry.items : []))
  const [error, setError] = useState<string | null>(null)
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        const result = fromDraft(draft, view.ingredients)
        if (!name.trim()) setError(t('error.name'))
        else if ('error' in result) setError(result.error)
        else change((p) => setEntry(p, slot, { kind: 'simple', name: name.trim(), items: result.items }), onClose)
      }}
    >
      <TextField label={t('slot.simpleName')} value={name} maxLength={80} onText={setName} />
      <p className="text-sm text-muted">{t('slot.simpleHint')}</p>
      <ItemsEditor draft={draft} ingredients={view.ingredients} onChange={setDraft} />
      {error && <ErrorText>{error}</ErrorText>}
      <Button type="submit" look="primary">
        {t('action.save')}
      </Button>
    </form>
  )
}

/** Felder nach dem Kochen, in denen die Reste noch gut sind, und alle schon gewählten. */
const reachableSlots = (plan: Plan, batch: CookBatch, current: SlotRef): SlotRef[] =>
  slotsInRange(plan.start, plan.end, plan.meals).filter((s) => {
    const entry = plan.slots[slotKey(s)]
    const eatsIt = entry?.kind === 'batch' && entry.batchId === batch.id
    const age = daysBetween(batch.cookedAt.date, s.date)
    return (
      compareSlots(s, current) !== 0 &&
      (eatsIt || (compareSlots(s, batch.cookedAt) > 0 && age <= MAX_LEFTOVER_DAYS + 1))
    )
  })

const BatchDetails = ({
  view,
  slot,
  batch,
  recipe,
  portions,
  change,
  onSwap,
}: {
  view: PlanView
  slot: SlotRef
  batch: CookBatch
  recipe: Recipe
  portions: number
  change: Change
  onSwap: (ingredientId: string) => void
}) => {
  const { plan, ingredients } = view
  const items = scaleItems(recipe.items, recipe.portions, batch.portions)
  const others = reachableSlots(plan, batch, slot)
  const note = slotKey(batch.cookedAt) === slotKey(slot) ? null : slotInfo(view, slot)?.note
  return (
    <div className="space-y-5">
      <div>
        <p className="text-lg font-semibold">{recipe.name}</p>
        {note && <p className="text-muted">{note}</p>}
      </div>
      <div>
        <Stepper
          label={t('slot.portions')}
          value={portions}
          onValue={(value) => {
            change((p) => eatBatchInSlot(p, slot, batch.id, value))
          }}
        />
        <Stepper
          label={t('slot.cooked')}
          value={batch.portions}
          min={assignedPortions(plan, batch.id)}
          onValue={(value) => {
            change((p) => setCookedPortions(p, batch.id, value))
          }}
        />
      </div>
      {others.length > 0 && (
        <fieldset>
          <legend className="font-semibold">{t('slot.alsoFor')}</legend>
          {others.map((other) => {
            const entry = plan.slots[slotKey(other)]
            const checked = entry?.kind === 'batch' && entry.batchId === batch.id
            const age = daysBetween(batch.cookedAt.date, other.date)
            const occupied = !checked && entry ? slotInfo(view, other)?.name : undefined
            return (
              <Check
                key={slotKey(other)}
                checked={checked}
                onChecked={(on) => {
                  change((p) =>
                    on ? eatBatchInSlot(p, other, batch.id, view.profile.persons) : clearSlot(p, other),
                  )
                }}
              >
                {slotTitle(other)}
                {occupied && <span className="text-muted"> ({t('slot.replaces', { name: occupied })})</span>}
                {age > MAX_LEFTOVER_DAYS && <span className="font-medium text-warn"> {tn('slot.days', age)}</span>}
              </Check>
            )
          })}
        </fieldset>
      )}
      <section>
        <h3 className="font-semibold">{t('slot.items', { portions: tn('portions', batch.portions) })}</h3>
        <ul>
          {items.map((item) => (
            <BatchItem key={item.ingredientId} item={item} batch={batch} ingredients={ingredients} change={change} onSwap={onSwap} />
          ))}
        </ul>
      </section>
    </div>
  )
}

const BatchItem = ({
  item,
  batch,
  ingredients,
  change,
  onSwap,
}: {
  item: RecipeItem
  batch: CookBatch
  ingredients: PlanView['ingredients']
  change: Change
  onSwap: (ingredientId: string) => void
}) => {
  const original = ingredients.get(item.ingredientId)
  const swap = batch.swaps.find((s) => s.from === item.ingredientId)
  const used = swap ? ingredients.get(swap.to) : original
  if (!original || !used) return null
  return (
    <li className="flex items-center justify-between gap-3 border-b border-line py-1">
      <span>
        {used.name}
        {swap && <span className="text-muted"> {t('slot.swapped', { name: original.name })}</span>}
        <span className="block text-sm text-muted">
          {item.amount === null ? t('items.toTaste') : formatAmount(item.amount * (swap?.factor ?? 1), used.unit)}
        </span>
      </span>
      {swap ? (
        <Button
          look="quiet"
          onClick={() => {
            change((p) => swapInBatch(p, batch.id, { from: swap.from, to: swap.from, factor: 1 }))
          }}
        >
          {t('swap.undo')}
        </Button>
      ) : (
        item.amount !== null && (
          <Button
            look="quiet"
            aria-label={t('swap.action', { name: original.name })}
            onClick={() => {
              onSwap(original.id)
            }}
          >
            {t('swap.short')}
          </Button>
        )
      )}
    </li>
  )
}
