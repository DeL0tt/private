import { useState } from 'react'
import { activePlan, activeProfile, openPlan, saveCopy } from '../../data/actions'
import { exportPlan } from '../../data/exportData'
import { addDays, localIsoDate } from '../../domain/dates'
import type { Plan } from '../../domain/types'
import { t } from '../../i18n'
import { Button, buttonClass, Dialog, ErrorText, Ready, TextField } from '../../ui/controls'
import { downloadFile } from '../../ui/download'
import { formatDate } from '../../ui/format'
import { go } from '../../ui/router'
import { storage, useSave, useWatch } from '../../ui/storage'
import { NewWeekDialog } from './PeriodDialogs'

const loadWeeks = async () => {
  const profile = await activeProfile(storage)
  const plans = (profile ? await storage.plans.listByProfile(profile.id) : []).sort((a, b) => b.start.date.localeCompare(a.start.date))
  return {
    hasProfile: profile !== null,
    activeId: (await activePlan(storage))?.id,
    weeks: plans.filter((p) => !p.isTemplate),
    templates: plans.filter((p) => p.isTemplate),
  }
}

type Open = { kind: 'new' } | { kind: 'copy' | 'template' | 'delete'; plan: Plan }

export const WeeksPage = () => {
  const loaded = useWatch(loadWeeks)
  const [open, setOpen] = useState<Open | null>(null)
  const { failed, save } = useSave()
  const close = () => {
    setOpen(null)
  }
  const actions = (plan: Plan) => (
    <div className="-ml-2 flex flex-wrap gap-x-3">
      <Button
        look="quiet"
        onClick={() => {
          setOpen({ kind: 'copy', plan })
        }}
      >
        {t(plan.isTemplate ? 'weeks.use' : 'weeks.copy')}
      </Button>
      {!plan.isTemplate && (
        <Button
          look="quiet"
          onClick={() => {
            setOpen({ kind: 'template', plan })
          }}
        >
          {t('weeks.saveTemplate')}
        </Button>
      )}
      <Button
        look="quiet"
        onClick={() => {
          save(
            exportPlan(storage, plan.id, localIsoDate(new Date())).then((file) => {
              downloadFile(file, plan.name)
            }),
          )
        }}
      >
        {t('action.export')}
      </Button>
      <Button
        look="warn"
        onClick={() => {
          setOpen({ kind: 'delete', plan })
        }}
      >
        {t('action.delete')}
      </Button>
    </div>
  )
  return (
    <div className="max-w-2xl">
      <h1 className="text-3xl font-bold">{t('weeks.title')}</h1>
      <div className="mt-4 flex flex-wrap gap-3">
        <Button
          look="primary"
          onClick={() => {
            if (loaded.state === 'ready' && !loaded.data.hasProfile) go('/setup')
            else setOpen({ kind: 'new' })
          }}
        >
          {t('weeks.new')}
        </Button>
        <a href="#/import" className={buttonClass('plain')}>
          {t('import.title')}
        </a>
      </div>
      {failed && <ErrorText>{t('app.saveError')}</ErrorText>}
      <Ready of={loaded}>
        {({ activeId, weeks, templates }) => (
          <>
            <h2 className="mt-8 text-xl font-bold">{t('weeks.weeks')}</h2>
            <ul>
              {weeks.map((plan) => (
                <li key={plan.id} className="border-b border-line py-3">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h3 className="font-semibold">{plan.name}</h3>
                      <p className="text-muted">
                        {t('weeks.range', { start: formatDate(plan.start.date), end: formatDate(plan.end.date) })}
                      </p>
                    </div>
                    {plan.id === activeId ? (
                      <span className="font-medium text-rim">{t('weeks.current')}</span>
                    ) : (
                      <Button
                        onClick={() => {
                          save(openPlan(storage, plan.id), () => {
                            go('/plan')
                          })
                        }}
                      >
                        {t('weeks.open')}
                      </Button>
                    )}
                  </div>
                  {actions(plan)}
                </li>
              ))}
            </ul>
            <h2 className="mt-8 text-xl font-bold">{t('weeks.templates')}</h2>
            {templates.length === 0 && <p className="mt-1 text-muted">{t('weeks.noTemplates')}</p>}
            <ul>
              {templates.map((plan) => (
                <li key={plan.id} className="border-b border-line py-3">
                  <h3 className="font-semibold">{plan.name}</h3>
                  {actions(plan)}
                </li>
              ))}
            </ul>
          </>
        )}
      </Ready>
      {open?.kind === 'new' && <NewWeekDialog onClose={close} />}
      {(open?.kind === 'copy' || open?.kind === 'template') && (
        <CopyDialog source={open.plan} asTemplate={open.kind === 'template'} onClose={close} />
      )}
      {open?.kind === 'delete' && (
        <Dialog title={t('action.deleteTitle', { name: open.plan.name })} onClose={close}>
          <p>{t('weeks.deleteText')}</p>
          <div className="mt-6 flex gap-3">
            <Button
              look="primary"
              onClick={() => {
                save(
                  storage.atomic(async () => {
                    await storage.listStates.remove(open.plan.id)
                    await storage.plans.remove(open.plan.id)
                  }),
                )
                close()
              }}
            >
              {t('action.delete')}
            </Button>
            <Button onClick={close}>{t('action.cancel')}</Button>
          </div>
        </Dialog>
      )}
    </div>
  )
}

const CopyDialog = ({ source, asTemplate, onClose }: { source: Plan; asTemplate: boolean; onClose: () => void }) => {
  const [name, setName] = useState(source.name)
  const [startDate, setStartDate] = useState(asTemplate ? source.start.date : addDays(source.start.date, 7))
  const [error, setError] = useState<string | null>(null)
  const { failed, save } = useSave()
  const title = asTemplate ? 'weeks.templateTitle' : source.isTemplate ? 'weeks.useTitle' : 'weeks.copyTitle'
  return (
    <Dialog title={t(title, { name: source.name })} onClose={onClose}>
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (!name.trim()) setError(t('error.name'))
          else if (!startDate) setError(t('period.error.invalid'))
          else {
            save(saveCopy(storage, source, { startDate, name: name.trim(), isTemplate: asTemplate }), () => {
              onClose()
              if (!asTemplate) go('/plan')
            })
          }
        }}
      >
        <TextField label={t('period.name')} value={name} maxLength={60} onText={setName} />
        {!asTemplate && (
          <TextField label={t('weeks.startDate')} type="date" value={startDate} onText={setStartDate} />
        )}
        {error && <ErrorText>{error}</ErrorText>}
        {failed && <ErrorText>{t('app.saveError')}</ErrorText>}
        <Button type="submit" look="primary">
          {t(asTemplate ? 'action.save' : 'period.create')}
        </Button>
      </form>
    </Dialog>
  )
}
