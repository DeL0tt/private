import { useState } from 'react'
import { loadPlan, type PlanView } from '../../data/loadPlan'
import { seedDemo } from '../../data/seedDemo'
import { localIsoDate, slotKey, slotsInRange } from '../../domain/dates'
import type { ShoppingLine } from '../../domain/shopping'
import { DEPARTMENTS, type SlotKey, type SlotRef } from '../../domain/types'
import { t } from '../../i18n'
import { demo } from '../../seed'
import { formatAmount, formatDay, formatMoney } from '../../ui/format'
import { storage, useWatch } from '../../ui/storage'

const loadFirstPlan = async (): Promise<PlanView | null> => {
  const plan = (await storage.plans.list()).find((p) => !p.isTemplate)
  return plan ? loadPlan(storage, plan.id, localIsoDate(new Date())) : null
}

export const Overview = () => {
  const result = useWatch(loadFirstPlan)
  return (
    <main className="mx-auto max-w-5xl px-4 pt-6 pb-16">
      {result.state === 'loading' && <p role="status">{t('app.loading')}</p>}
      {result.state === 'error' && <p role="alert">{t('app.error')}</p>}
      {result.state === 'ready' && (result.data ? <Week view={result.data} /> : <Empty />)}
    </main>
  )
}

const Empty = () => {
  const [failed, setFailed] = useState(false)
  return (
    <section className="max-w-md py-12">
      <h1 className="text-2xl font-semibold">{t('empty.title')}</h1>
      <p className="mt-2 text-muted">{t('empty.text')}</p>
      <button
        type="button"
        className="mt-6 min-h-12 rounded-md bg-accent px-5 font-medium text-on-accent"
        onClick={() => {
          seedDemo(storage, demo).catch(() => {
            setFailed(true)
          })
        }}
      >
        {t('empty.action')}
      </button>
      {failed && (
        <p role="alert" className="mt-4 text-warn">
          {t('app.error')}
        </p>
      )}
    </section>
  )
}

const Week = ({ view }: { view: PlanView }) => {
  const { total, remaining, estimated, unpriced } = view.list.totals
  return (
    <>
      <header>
        <h1 className="text-2xl font-semibold">{view.plan.name}</h1>
        <p className="text-muted">{t('plan.shopping', { date: formatDay(view.plan.shoppingDate) })}</p>
        <dl className="mt-5 flex gap-10 border-y border-line py-4 tabular-nums">
          <div>
            <dt className="text-sm text-muted">{t('budget.total')}</dt>
            <dd className="text-3xl font-semibold">{formatMoney(total)}</dd>
          </div>
          <div className={remaining < 0 ? 'text-warn' : 'text-accent'}>
            <dt className="text-sm">{t(remaining < 0 ? 'budget.over' : 'budget.remaining')}</dt>
            <dd className="text-3xl font-semibold">{formatMoney(Math.abs(remaining))}</dd>
          </div>
        </dl>
        {estimated > 0 && (
          <p className="mt-2 text-sm text-muted">{t('budget.estimated', { amount: formatMoney(estimated) })}</p>
        )}
        {unpriced > 0 && <p className="mt-1 text-sm text-warn">{t('budget.unpriced', { count: unpriced })}</p>}
      </header>
      <div className="mt-8 grid gap-10 md:grid-cols-2">
        <PlanDays view={view} />
        <ShoppingLines lines={view.list.lines} />
      </div>
    </>
  )
}

const describeSlot = ({ plan, recipes }: PlanView, slot: SlotRef): { text: string; note?: string } => {
  const entry = plan.slots[slotKey(slot)]
  if (!entry) return { text: t('plan.empty') }
  if (entry.kind === 'out') return { text: t('plan.out') }
  if (entry.kind === 'simple') return { text: entry.name }
  const batch = plan.batches.find((b) => b.id === entry.batchId)
  const recipe = batch && recipes.get(batch.recipeId)
  if (!recipe) return { text: t('plan.empty') }
  const key: SlotKey = slotKey(batch.cookedAt)
  return key === slotKey(slot) ? { text: recipe.name } : { text: recipe.name, note: t('plan.leftover') }
}

const PlanDays = ({ view }: { view: PlanView }) => {
  const slots = slotsInRange(view.plan.start, view.plan.end, view.plan.meals)
  const days = [...new Set(slots.map((s) => s.date))]
  return (
    <section aria-labelledby="plan-title">
      <h2 id="plan-title" className="text-xl font-semibold">
        {t('plan.title')}
      </h2>
      {days.map((date) => (
        <section key={date} className="mt-5">
          <h3 className="font-medium">{formatDay(date)}</h3>
          <dl>
            {slots
              .filter((s) => s.date === date)
              .map((slot) => {
                const { text, note } = describeSlot(view, slot)
                return (
                  <div key={slot.meal} className="grid grid-cols-[4.5rem_1fr] border-b border-line py-2">
                    <dt className="text-muted">{t(`meal.${slot.meal}`)}</dt>
                    <dd>
                      {text}
                      {note && <span className="text-muted"> ({note})</span>}
                    </dd>
                  </div>
                )
              })}
          </dl>
        </section>
      ))}
      {view.plan.snacks.length > 0 && (
        <section className="mt-5">
          <h3 className="font-medium">{t('plan.snacks')}</h3>
          <ul>
            {view.plan.snacks.map(({ ingredientId, amount }) => {
              const ingredient = view.ingredients.get(ingredientId)
              return (
                ingredient && (
                  <li key={ingredientId} className="flex justify-between border-b border-line py-2">
                    <span>{ingredient.name}</span>
                    {amount !== null && <span className="text-muted">{formatAmount(amount, ingredient.unit)}</span>}
                  </li>
                )
              )
            })}
          </ul>
        </section>
      )}
    </section>
  )
}

const packText = ({ ingredient, product, packs }: ShoppingLine): string =>
  t('list.packs', {
    count: packs,
    size:
      ingredient.unit === 'piece' && ingredient.packLabel && product.packSize === 1
        ? ingredient.packLabel
        : formatAmount(product.packSize, ingredient.unit),
  })

const ShoppingLines = ({ lines }: { lines: ShoppingLine[] }) => (
  <section aria-labelledby="list-title">
    <h2 id="list-title" className="text-xl font-semibold">
      {t('list.title')}
    </h2>
    {DEPARTMENTS.filter((d) => lines.some((l) => l.ingredient.department === d)).map((department) => (
      <section key={department} className="mt-5">
        <h3 className="font-medium">{t(`department.${department}`)}</h3>
        <ul>
          {lines
            .filter((l) => l.ingredient.department === department)
            .map((line) => (
              <li
                key={line.ingredient.id}
                className="grid grid-cols-[1fr_auto_5rem] gap-3 border-b border-line py-2 tabular-nums"
              >
                <span>{line.product.name}</span>
                <span className="text-muted">{packText(line)}</span>
                <span className="text-right">
                  {line.total === null ? t('list.noPrice') : formatMoney(line.total)}
                </span>
              </li>
            ))}
        </ul>
      </section>
    ))}
  </section>
)
