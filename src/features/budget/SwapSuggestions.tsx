import { useMemo, useState } from 'react'
import { updatePlan } from '../../data/actions'
import type { PlanView } from '../../data/loadPlan'
import { swapInWeek } from '../../domain/planEdit'
import { suggestSwaps } from '../../domain/suggest'
import type { Plan } from '../../domain/types'
import { t } from '../../i18n'
import { swapOptions } from '../../seed'
import { Button, ErrorText } from '../../ui/controls'
import { storage, useSave } from '../../ui/storage'

/** Günstigere Zutaten für diese Woche. Der letzte Tausch lässt sich zurücknehmen. */
export const SwapSuggestions = ({ view }: { view: PlanView }) => {
  const { plan, recipes, ingredients } = view
  const [last, setLast] = useState<{ before: Plan; text: string } | null>(null)
  const { failed, save } = useSave()
  const suggestions = useMemo(() => suggestSwaps(swapOptions, { ...view, bought: view.state.bought }), [view])
  const name = (id: string) => ingredients.get(id)?.name ?? ''
  if (suggestions.length === 0 && !last) return null
  return (
    <section className="mt-4">
      <h2 className="font-semibold">{t('suggest.title')}</h2>
      {last && (
        <p role="status" className="flex items-center justify-between gap-3">
          {last.text}
          <Button
            look="quiet"
            onClick={() => {
              const { batches, slots, snacks } = last.before
              save(
                updatePlan(storage, plan.id, (p) => ({ ...p, batches, slots, snacks })),
                () => {
                  setLast(null)
                },
              )
            }}
          >
            {t('suggest.undo')}
          </Button>
        </p>
      )}
      <ul>
        {suggestions.map(({ swap, saving }) => {
          const names = { from: name(swap.from), to: name(swap.to) }
          return (
            <li key={swap.from} className="flex items-center justify-between gap-3 border-b border-line py-1">
              <span>
                {t('suggest.option', names)}
                <span className="block text-sm text-muted">
                  {t('suggest.saving', { euros: Math.round(saving / 100) })}
                </span>
              </span>
              <Button
                aria-label={t('swap.action', { name: names.from })}
                onClick={() => {
                  save(
                    updatePlan(storage, plan.id, (p) => swapInWeek(p, recipes, swap)),
                    () => {
                      setLast({ before: plan, text: t('suggest.done', names) })
                    },
                  )
                }}
              >
                {t('swap.short')}
              </Button>
            </li>
          )
        })}
      </ul>
      {failed && <ErrorText>{t('app.saveError')}</ErrorText>}
    </section>
  )
}
