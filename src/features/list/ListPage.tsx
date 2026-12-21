import { useState, type ReactNode } from 'react'
import { completeShopping, newId, reopenShopping, updateList, updatePlan } from '../../data/actions'
import type { PlanView } from '../../data/loadPlan'
import { localIsoDate } from '../../domain/dates'
import { customKey, isBought, lineAmount, type ShoppingLine } from '../../domain/shopping'
import { DEPARTMENTS, type Amounts, type CustomItem, type Department } from '../../domain/types'
import { t, tn } from '../../i18n'
import { BudgetRing } from '../../ui/BudgetRing'
import { Button, buttonClass, Check, Dialog, ErrorText, Ready, SelectField, Stepper, TextField } from '../../ui/controls'
import { formatAmount, formatDay, moneyInput, parseMoney } from '../../ui/format'
import { storage, useSave, useWatch } from '../../ui/storage'
import { EmptyPlan } from '../plan/PlanPage'
import { usePlanView } from '../plan/usePlanView'
import { loadStores } from '../stores/storeLabel'

const packText = ({ ingredient, product, packs }: ShoppingLine): string =>
  t('list.packs', {
    count: packs,
    size:
      ingredient.unit === 'piece' && ingredient.packLabel && product.packSize === 1
        ? ingredient.packLabel
        : formatAmount(product.packSize, ingredient.unit),
  })

export const ListPage = () => (
  <Ready of={usePlanView()}>{(view) => (view ? <List key={view.plan.id} view={view} /> : <EmptyPlan />)}</Ready>
)

const List = ({ view }: { view: PlanView }) => {
  const { plan, list, state } = view
  const [open, setOpen] = useState<'add' | 'complete' | CustomItem | null>(null)
  const { failed, save } = useSave()
  const close = () => {
    setOpen(null)
  }
  const locked = state.completed !== null
  const all = list.lines.length + list.customItems.length
  const done =
    list.lines.filter((l) => isBought(l, state.bought)).length +
    list.customItems.filter((c) => customKey(c) in state.bought).length

  /** Setzt die gekaufte Menge, `null` nimmt das Häkchen weg. */
  const mark = (key: string, amount: number | null) => {
    save(
      updateList(storage, plan.id, (s) => {
        const bought: Amounts = Object.fromEntries(Object.entries(s.bought).filter(([k]) => k !== key))
        return { ...s, bought: amount === null ? bought : { ...bought, [key]: amount } }
      }),
    )
  }

  return (
    <div className="max-w-xl">
      <h1 className="text-3xl font-bold">{t('list.title')}</h1>
      <StoreChoice view={view} />
      <div className="sticky top-0 z-10 -mx-4 mt-2 border-b border-line bg-paper px-4 py-2 md:mx-0 md:px-0">
        <BudgetRing list={list} budget={plan.budget} compact />
      </div>
      {failed && <ErrorText>{t('app.saveError')}</ErrorText>}

      {state.completed && (
        <section className="mt-5">
          <h2 className="text-lg font-bold">{t('list.completed', { date: formatDay(state.completed.date) })}</h2>
          <p className="text-muted">{t('list.completedText')}</p>
          <div className="mt-2 flex flex-wrap gap-3">
            <a href="#/stock" className={buttonClass('plain')}>
              {t('stock.title')}
            </a>
            <Button
              onClick={() => {
                save(reopenShopping(storage, plan.id))
              }}
            >
              {t('list.reopen')}
            </Button>
          </div>
        </section>
      )}

      {all === 0 ? (
        <p className="mt-6 text-lg text-muted">{t('list.empty')}</p>
      ) : (
        <p role="status" className="mt-4 text-muted">
          {t('list.progress', { done, all })}
        </p>
      )}
      {DEPARTMENTS.map((department) => {
        const lines = list.lines.filter((l) => l.ingredient.department === department)
        const own = list.customItems.filter((c) => c.department === department)
        return (
          lines.length + own.length > 0 && (
            <DepartmentSection key={department} department={department}>
              {lines.map((line) => {
                const { id, unit } = line.ingredient
                const checked = isBought(line, state.bought)
                const already = state.bought[id]
                return (
                  <Item
                    key={id}
                    name={line.product.name}
                    amount={packText(line)}
                    note={
                      !checked && already
                        ? t('list.moreNeeded', { amount: formatAmount(already, unit) })
                        : undefined
                    }
                    checked={checked}
                    disabled={locked}
                    onChecked={(on) => {
                      mark(id, on ? lineAmount(line) : null)
                    }}
                  />
                )
              })}
              {own.map((item) => (
                <Item
                  key={item.id}
                  name={item.name}
                  amount={t('list.ownPacks', { count: item.packs })}
                  checked={customKey(item) in state.bought}
                  disabled={locked}
                  onChecked={(on) => {
                    mark(customKey(item), on ? item.packs : null)
                  }}
                  onEdit={() => {
                    setOpen(item)
                  }}
                />
              ))}
            </DepartmentSection>
          )
        )
      })}

      {!locked && (
        <div className="mt-6 flex flex-wrap gap-3">
          <Button
            onClick={() => {
              setOpen('add')
            }}
          >
            {t('list.addOwn')}
          </Button>
          {all > 0 && (
            <Button
              look="primary"
              onClick={() => {
                setOpen('complete')
              }}
            >
              {t('list.complete')}
            </Button>
          )}
        </div>
      )}
      {list.covered.length > 0 && (
        <section className="mt-8">
          <h2 className="text-lg font-bold">{t('list.covered')}</h2>
          <p className="text-muted">{list.covered.map((l) => l.ingredient.name).join(', ')}</p>
        </section>
      )}

      {open === 'complete' && (
        <CompleteDialog
          missing={all - done}
          onClose={close}
          onComplete={(everything) => {
            save(completeShopping(storage, plan.id, localIsoDate(new Date()), everything), () => {
              close()
              // Die Bestätigung steht oben.
              window.scrollTo(0, 0)
            })
          }}
        />
      )}
      {open && open !== 'complete' && (
        <CustomItemDialog planId={plan.id} item={open === 'add' ? null : open} onClose={close} />
      )}
    </div>
  )
}

const StoreChoice = ({ view }: { view: PlanView }) => {
  const stores = useWatch(loadStores)
  const { failed, save } = useSave()
  if (stores.state !== 'ready') return null
  const options = stores.data.map(({ store, label }) => ({ value: store.id, label }))
  return (
    <div className="mt-2 flex flex-wrap items-end gap-x-3 gap-y-1">
      {view.store ? (
        <div className="min-w-48 flex-1">
          <SelectField
            label={t('list.store')}
            hideLabel
            value={view.store.id}
            options={options}
            onValue={(storeId) => {
              save(updatePlan(storage, view.plan.id, (p) => ({ ...p, storeId })))
            }}
          />
        </div>
      ) : (
        <p className="self-center text-muted">{t('list.noStore')}</p>
      )}
      <a href="#/stores" className={buttonClass('quiet')}>
        {t('list.manageStores')}
      </a>
      {failed && <ErrorText>{t('app.saveError')}</ErrorText>}
    </div>
  )
}

const DepartmentSection = ({ department, children }: { department: Department; children: ReactNode }) => (
  <section className="mt-5">
    <h2 className="text-lg font-bold">{t(`department.${department}`)}</h2>
    <ul>{children}</ul>
  </section>
)

/** Die ganze Zeile ist die Tippfläche, damit eine Hand reicht. */
const Item = ({
  name,
  amount,
  note,
  checked,
  disabled,
  onChecked,
  onEdit,
}: {
  name: string
  amount: string
  note?: string | undefined
  checked: boolean
  disabled: boolean
  onChecked: (checked: boolean) => void
  onEdit?: () => void
}) => (
  <li className="flex items-center border-b border-line">
    <label className="flex min-h-14 flex-1 cursor-pointer items-center gap-4 py-2">
      <input
        type="checkbox"
        className="size-7 shrink-0 accent-rim"
        checked={checked}
        disabled={disabled}
        onChange={(e) => {
          onChecked(e.target.checked)
        }}
      />
      <span className={`flex-1 text-lg ${checked ? 'text-muted line-through' : ''}`}>
        {name}
        {note && <span className="block text-sm font-medium text-warn">{note}</span>}
      </span>
      <span className="text-muted tabular-nums">{amount}</span>
    </label>
    {onEdit && !disabled && (
      <Button look="quiet" className="ml-2" aria-label={t('list.editOwn', { name })} onClick={onEdit}>
        {t('action.edit')}
      </Button>
    )}
  </li>
)

const CompleteDialog = ({
  missing,
  onClose,
  onComplete,
}: {
  missing: number
  onClose: () => void
  onComplete: (everythingBought: boolean) => void
}) => {
  const [everything, setEverything] = useState(false)
  return (
    <Dialog title={t('list.complete')} onClose={onClose}>
      <p>{t('list.completeText')}</p>
      {missing > 0 && (
        <div className="mt-4">
          <p className="font-medium">{tn('list.open', missing)}</p>
          <Check checked={everything} onChecked={setEverything}>
            {t('list.boughtAll')}
          </Check>
        </div>
      )}
      <div className="mt-6 flex gap-3">
        <Button
          look="primary"
          onClick={() => {
            onComplete(everything)
          }}
        >
          {t('list.complete')}
        </Button>
        <Button onClick={onClose}>{t('action.cancel')}</Button>
      </div>
    </Dialog>
  )
}

const DEPARTMENT_OPTIONS = DEPARTMENTS.map((value) => ({ value, label: t(`department.${value}`) }))

const CustomItemDialog = ({
  planId,
  item,
  onClose,
}: {
  planId: string
  item: CustomItem | null
  onClose: () => void
}) => {
  const [values, setValues] = useState<CustomItem>(
    () => item ?? { id: newId(), name: '', packs: 1, cents: null, department: 'other' },
  )
  const [price, setPrice] = useState(moneyInput(values.cents))
  const [error, setError] = useState<string | null>(null)
  const { failed, save } = useSave()
  const store = (next: CustomItem | null) => {
    save(
      updateList(storage, planId, (s) => ({
        ...s,
        customItems: [...s.customItems.filter((c) => c.id !== values.id), ...(next ? [next] : [])],
        bought: next
          ? s.bought
          : Object.fromEntries(Object.entries(s.bought).filter(([key]) => key !== customKey(values))),
      })),
      onClose,
    )
  }
  return (
    <Dialog title={t('list.ownTitle')} onClose={onClose}>
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          const cents = price.trim() === '' ? null : parseMoney(price)
          if (!values.name.trim()) setError(t('error.name'))
          else if (cents === null && price.trim() !== '') setError(t('error.money'))
          else store({ ...values, name: values.name.trim(), cents })
        }}
      >
        <TextField
          label={t('list.ownName')}
          value={values.name}
          maxLength={60}
          onText={(name) => {
            setValues({ ...values, name })
          }}
        />
        <Stepper
          label={t('list.ownCount')}
          value={values.packs}
          onValue={(packs) => {
            setValues({ ...values, packs })
          }}
        />
        <TextField
          label={t('list.ownPrice')}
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
            setValues({ ...values, department })
          }}
        />
        {error && <ErrorText>{error}</ErrorText>}
        {failed && <ErrorText>{t('app.saveError')}</ErrorText>}
        <div className="flex gap-3">
          <Button type="submit" look="primary">
            {t('action.save')}
          </Button>
          {item && (
            <Button
              look="warn"
              onClick={() => {
                store(null)
              }}
            >
              {t('action.delete')}
            </Button>
          )}
        </div>
      </form>
    </Dialog>
  )
}
