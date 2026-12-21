import { useState } from 'react'
import { createPlan, updatePlan, type NewPlan } from '../../data/actions'
import { addDays, localIsoDate } from '../../domain/dates'
import { changePeriod, checkPeriod, lostByPeriod } from '../../domain/planEdit'
import { MEALS, type Plan, type SlotRef } from '../../domain/types'
import { t, tn } from '../../i18n'
import { Button, Check, Dialog, ErrorText, SelectField, Stepper, TextField } from '../../ui/controls'
import { moneyInput, nextMonday, parseMoney } from '../../ui/format'
import { go } from '../../ui/router'
import { storage, useSave, useWatch } from '../../ui/storage'

const mealOptions = MEALS.map((value) => ({ value, label: t(`meal.${value}`) }))

const SlotField = ({ label, value, onValue }: { label: string; value: SlotRef; onValue: (slot: SlotRef) => void }) => (
  <fieldset>
    <legend className="mb-1 font-medium">{label}</legend>
    <div className="grid grid-cols-[1.4fr_1fr] gap-2 [&_label]:sr-only">
      <TextField
        label={t('period.day', { label })}
        type="date"
        value={value.date}
        onText={(date) => {
          onValue({ ...value, date })
        }}
      />
      <SelectField
        label={t('period.meal', { label })}
        value={value.meal}
        options={mealOptions}
        onValue={(meal) => {
          onValue({ ...value, meal })
        }}
      />
    </div>
  </fieldset>
)

const PeriodForm = ({
  initial,
  plan,
  submit,
  failed,
  children,
  onSubmit,
}: {
  initial: NewPlan
  plan?: Plan
  submit: string
  failed: boolean
  children?: React.ReactNode
  onSubmit: (values: NewPlan) => void
}) => {
  const [values, setValues] = useState(initial)
  const [budget, setBudget] = useState(moneyInput(initial.budget))
  const [error, setError] = useState<string | null>(null)
  const set = (part: Partial<NewPlan>) => {
    setValues({ ...values, ...part })
  }
  const periodError = checkPeriod(values)
  const lost = plan && !periodError ? lostByPeriod(plan, values) : 0
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        const cents = parseMoney(budget)
        if (!values.name.trim()) setError(t('error.name'))
        else if (periodError) setError(t(`period.error.${periodError}`))
        else if (!values.shoppingDate) setError(t('period.error.shopping'))
        else if (cents === null) setError(t('error.money'))
        else onSubmit({ ...values, name: values.name.trim(), budget: cents })
      }}
    >
      <TextField
        label={t('period.name')}
        value={values.name}
        maxLength={60}
        onText={(name) => {
          set({ name })
        }}
      />
      <SlotField
        label={t('period.start')}
        value={values.start}
        onValue={(start) => {
          set({ start })
        }}
      />
      <SlotField
        label={t('period.end')}
        value={values.end}
        onValue={(end) => {
          set({ end })
        }}
      />
      <fieldset>
        <legend className="font-medium">{t('period.meals')}</legend>
        <div className="flex flex-wrap gap-x-6">
          {MEALS.map((meal) => (
            <Check
              key={meal}
              checked={values.meals.includes(meal)}
              onChecked={(on) => {
                set({ meals: MEALS.filter((m) => (m === meal ? on : values.meals.includes(m))) })
              }}
            >
              {t(`meal.${meal}`)}
            </Check>
          ))}
        </div>
      </fieldset>
      <div className="grid grid-cols-2 gap-3">
        <TextField
          label={t('period.shopping')}
          type="date"
          value={values.shoppingDate}
          onText={(shoppingDate) => {
            set({ shoppingDate })
          }}
        />
        <TextField label={t('period.budget')} inputMode="decimal" value={budget} onText={setBudget} />
      </div>
      {children}
      {lost > 0 && <p className="font-medium text-warn">{tn('period.lost', lost)}</p>}
      {error && <ErrorText>{error}</ErrorText>}
      {failed && <ErrorText>{t('app.saveError')}</ErrorText>}
      <Button type="submit" look="primary">
        {submit}
      </Button>
    </form>
  )
}

export const EditPeriodDialog = ({ plan, onClose }: { plan: Plan; onClose: () => void }) => {
  const { failed, save } = useSave()
  return (
    <Dialog title={t('period.editTitle')} onClose={onClose}>
      <PeriodForm
        initial={plan}
        plan={plan}
        submit={t('action.save')}
        failed={failed}
        onSubmit={({ name, budget, shoppingDate, start, end, meals }) => {
          save(
            updatePlan(storage, plan.id, (p) => ({
              ...changePeriod(p, { start, end, meals }),
              name,
              budget,
              shoppingDate,
            })),
            onClose,
          )
        }}
      />
    </Dialog>
  )
}

const loadProfiles = () => storage.profiles.list()

export const NewWeekDialog = ({ onClose }: { onClose: () => void }) => {
  const profiles = useWatch(loadProfiles)
  const [persons, setPersons] = useState(1)
  const { failed, save } = useSave()
  if (profiles.state !== 'ready') return null
  const start = nextMonday(localIsoDate(new Date()))
  return (
    <Dialog title={t('period.newTitle')} onClose={onClose}>
      <PeriodForm
        initial={{
          name: t('period.defaultName'),
          start: { date: start, meal: 'breakfast' },
          end: { date: addDays(start, 6), meal: 'dinner' },
          meals: [...MEALS],
          shoppingDate: addDays(start, -1),
          budget: profiles.data[0]?.budget ?? 3500,
        }}
        submit={t('period.create')}
        failed={failed}
        onSubmit={(values) => {
          const first = {
            name: t('period.defaultName'), persons, budget: values.budget, diet: 'all' as const,
            allergies: [], dislikes: [], equipment: [], homeStoreId: null,
          }
          save(createPlan(storage, values, first), () => {
            onClose()
            go('/plan')
          })
        }}
      >
        {profiles.data.length === 0 && (
          <Stepper label={t('period.persons')} value={persons} onValue={setPersons} />
        )}
      </PeriodForm>
    </Dialog>
  )
}
