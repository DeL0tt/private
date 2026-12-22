import { useCallback, useState, useSyncExternalStore } from 'react'
import { activeProfile, updatePlan } from '../../data/actions'
import type { PlanView } from '../../data/loadPlan'
import { seedDemo } from '../../data/seed'
import { localIsoDate, slotKey, slotsInRange } from '../../domain/dates'
import type { SlotRef } from '../../domain/types'
import { t } from '../../i18n'
import { demo } from '../../seed'
import { Button, buttonClass, Dialog, ErrorText, Ready } from '../../ui/controls'
import { formatAmount, formatDay, formatDayNumber, formatWeekday, formatWeekdayShort } from '../../ui/format'
import { Issues, mentionsAllergy, planIssueText } from '../../ui/issues'
import { fromDraft, ItemsEditor, toDraft } from '../../ui/ItemsEditor'
import { go } from '../../ui/router'
import { storage, useSave, useWatch } from '../../ui/storage'
import { EditPeriodDialog, NewWeekDialog } from '../weeks/PeriodDialogs'
import { BudgetRing } from '../budget/BudgetRing'
import { SlotDialog } from './SlotDialog'
import { slotInfo } from './slotInfo'
import { usePlanView } from './usePlanView'

const wide = window.matchMedia('(min-width: 48rem)')
const useWide = () =>
  useSyncExternalStore(
    (changed) => {
      wide.addEventListener('change', changed)
      return () => {
        wide.removeEventListener('change', changed)
      }
    },
    () => wide.matches,
  )

export const PlanPage = () => (
  <Ready of={usePlanView()}>{(view) => (view ? <Week key={view.plan.id} view={view} /> : <EmptyPlan />)}</Ready>
)

export const EmptyPlan = () => {
  const [creating, setCreating] = useState(false)
  const { failed, save } = useSave()
  const profile = useWatch(useCallback(() => activeProfile(storage), []))
  return (
    <section className="max-w-md py-10">
      <h1 className="text-3xl font-bold">{t('empty.title')}</h1>
      <p className="mt-3 text-lg text-muted">{t('empty.text')}</p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Button
          look="primary"
          onClick={() => {
            if (profile.state === 'ready' && !profile.data) go('/setup')
            else setCreating(true)
          }}
        >
          {t('empty.own')}
        </Button>
        <Button
          onClick={() => {
            save(seedDemo(storage, demo))
          }}
        >
          {t('empty.demo')}
        </Button>
      </div>
      <div className="mt-4 -ml-2 flex flex-wrap gap-x-3">
        <a href="#/import" className={buttonClass('quiet')}>
          {t('import.title')}
        </a>
        <a href="#/settings" className={buttonClass('quiet')}>
          {t('settings.title')}
        </a>
      </div>
      {failed && <ErrorText>{t('app.saveError')}</ErrorText>}
      {creating && (
        <NewWeekDialog
          onClose={() => {
            setCreating(false)
          }}
        />
      )}
    </section>
  )
}

const Week = ({ view }: { view: PlanView }) => {
  const { plan } = view
  const [slot, setSlot] = useState<SlotRef | null>(null)
  const [dialog, setDialog] = useState<'period' | 'snacks' | null>(null)
  const isWide = useWide()
  const slots = slotsInRange(plan.start, plan.end, plan.meals)
  const days = [...new Set(slots.map((s) => s.date))]
  const close = () => {
    setDialog(null)
  }

  return (
    <>
      <header className="flex flex-col gap-5 md:flex-row md:items-start md:justify-between">
        <div>
          <div className="flex flex-wrap items-start justify-between gap-x-3">
            <h1 className="text-3xl font-bold">{plan.name}</h1>
            <a href="#/settings" className={`${buttonClass('quiet')} -mr-2 shrink-0`}>
              {t('settings.title')}
            </a>
          </div>
          <p className="mt-1 text-muted">{t('plan.shopping', { date: formatDay(plan.shoppingDate) })}</p>
          <div className="-ml-2 flex flex-wrap gap-x-3">
            <Button
              look="quiet"
              onClick={() => {
                setDialog('period')
              }}
            >
              {t('plan.settings')}
            </Button>
            <a href="#/weeks" className={buttonClass('quiet')}>
              {t('plan.weeks')}
            </a>
          </div>
        </div>
        <BudgetRing view={view} />
      </header>

      <div className="mt-6">
        {isWide ? (
          <Grid view={view} days={days} slots={slots} onSlot={setSlot} />
        ) : (
          <DayView view={view} days={days} slots={slots} onSlot={setSlot} />
        )}
      </div>
      {mentionsAllergy(view.issues) && <p className="mt-3 text-sm text-muted">{t('issue.allergyBasis')}</p>}

      <Snacks
        view={view}
        onEdit={() => {
          setDialog('snacks')
        }}
      />

      {slot && (
        <SlotDialog
          key={slotKey(slot)}
          view={view}
          slot={slot}
          onClose={() => {
            setSlot(null)
          }}
        />
      )}
      {dialog === 'period' && <EditPeriodDialog plan={plan} onClose={close} />}
      {dialog === 'snacks' && <SnacksDialog view={view} onClose={close} />}
    </>
  )
}

interface DaysProps {
  view: PlanView
  days: string[]
  slots: SlotRef[]
  onSlot: (slot: SlotRef) => void
}

const SlotButton = ({ view, slot, onSlot }: { view: PlanView; slot: SlotRef; onSlot: DaysProps['onSlot'] }) => {
  const info = slotInfo(view, slot)
  return (
    <button
      type="button"
      className={`flex h-full min-h-16 w-full flex-col justify-center rounded-lg px-3 py-2 text-left ${
        info ? (info.tint ?? 'bg-raised') : 'border border-dashed border-field text-muted'
      }`}
      onClick={() => {
        onSlot(slot)
      }}
    >
      <span className={info ? 'font-medium' : ''}>{info?.name ?? t('plan.add')}</span>
      {info?.note && <span className="text-sm">{info.note}</span>}
      {info && <Issues texts={info.issues} />}
    </button>
  )
}

const Grid = ({ view, days, slots, onSlot }: DaysProps) => (
  <table className="w-full table-fixed border-separate border-spacing-1.5">
    <thead>
      <tr>
        <th scope="col" className="w-32">
          <span className="sr-only">{t('plan.day')}</span>
        </th>
        {view.plan.meals.map((meal) => (
          <th key={meal} scope="col" className="px-3 text-left font-medium text-muted">
            {t(`meal.${meal}`)}
          </th>
        ))}
      </tr>
    </thead>
    <tbody>
      {days.map((date) => (
        <tr key={date} className="h-16">
          <th scope="row" className="text-left font-semibold">
            {formatDay(date)}
          </th>
          {view.plan.meals.map((meal) => {
            const slot = slots.find((s) => s.date === date && s.meal === meal)
            return (
              <td key={meal} className="h-16 p-0">
                {slot && <SlotButton view={view} slot={slot} onSlot={onSlot} />}
              </td>
            )
          })}
        </tr>
      ))}
    </tbody>
  </table>
)

const DayView = ({ view, days, slots, onSlot }: DaysProps) => {
  const [chosen, setChosen] = useState(() => localIsoDate(new Date()))
  const day = days.includes(chosen) ? chosen : days[0]
  if (!day) return null
  return (
    <>
      <div role="group" aria-label={t('plan.days')} className="-mx-4 flex gap-1.5 overflow-x-auto px-4 py-1">
        {days.map((date) => (
          <button
            key={date}
            type="button"
            aria-pressed={date === day}
            className="relative flex min-h-14 min-w-12 flex-1 flex-col items-center justify-center rounded-lg text-muted aria-pressed:bg-rim aria-pressed:text-on-rim"
            onClick={() => {
              setChosen(date)
            }}
          >
            <span className="text-sm">{formatWeekdayShort(date)}</span>
            <span className="text-lg leading-tight font-bold">{formatDayNumber(date).replace('.', '')}</span>
            <span className="sr-only">{formatDay(date)}</span>
          </button>
        ))}
      </div>
      <h2 className="mt-4 text-xl font-bold">{formatWeekday(day)}</h2>
      <ul className="mt-2 space-y-3">
        {slots
          .filter((s) => s.date === day)
          .map((slot) => (
            <li key={slot.meal}>
              <h3 className="mb-1 text-muted">{t(`meal.${slot.meal}`)}</h3>
              <SlotButton view={view} slot={slot} onSlot={onSlot} />
            </li>
          ))}
      </ul>
    </>
  )
}

const Snacks = ({ view, onEdit }: { view: PlanView; onEdit: () => void }) => {
  const issues = view.issues.flatMap((i) =>
    i.kind === 'food' && i.where === 'snacks' ? [planIssueText(i, view.ingredients)] : [],
  )
  return (
    <section className="mt-8 max-w-xl">
      <h2 className="text-xl font-bold">{t('plan.snacks')}</h2>
      {view.plan.snacks.length === 0 ? (
        <p className="mt-1 text-muted">{t('plan.noSnacks')}</p>
      ) : (
        <ul className="mt-1">
          {view.plan.snacks.map(({ ingredientId, amount }) => {
            const ingredient = view.ingredients.get(ingredientId)
            return (
              ingredient && (
                <li key={ingredientId} className="flex justify-between border-b border-line py-2">
                  <span>{ingredient.name}</span>
                  <span className="text-muted">
                    {amount === null ? t('items.toTaste') : formatAmount(amount, ingredient.unit)}
                  </span>
                </li>
              )
            )
          })}
        </ul>
      )}
      <Issues texts={issues} />
      <Button className="mt-3" onClick={onEdit}>
        {t('plan.editSnacks')}
      </Button>
    </section>
  )
}

const SnacksDialog = ({ view, onClose }: { view: PlanView; onClose: () => void }) => {
  const [draft, setDraft] = useState(() => toDraft(view.plan.snacks))
  const [error, setError] = useState<string | null>(null)
  const { failed, save } = useSave()
  return (
    <Dialog title={t('plan.snacks')} onClose={onClose}>
      <ItemsEditor draft={draft} ingredients={view.ingredients} onChange={setDraft} />
      {error && <ErrorText>{error}</ErrorText>}
      {failed && <ErrorText>{t('app.saveError')}</ErrorText>}
      <Button
        look="primary"
        className="mt-6"
        onClick={() => {
          const result = fromDraft(draft, view.ingredients)
          if ('error' in result) setError(result.error)
          else save(updatePlan(storage, view.plan.id, (p) => ({ ...p, snacks: result.items })), onClose)
        }}
      >
        {t('action.save')}
      </Button>
    </Dialog>
  )
}
