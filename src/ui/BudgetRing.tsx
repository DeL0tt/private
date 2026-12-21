import { useId, useState } from 'react'
import { budgetStatus } from '../domain/budget'
import { mostExpensive, type ShoppingList } from '../domain/shopping'
import type { Cents } from '../domain/types'
import { t, tn } from '../i18n'
import { formatMoney } from './format'

const RADIUS = 44
const LENGTH = 2 * Math.PI * RADIUS

const approx = (cents: Cents) =>
  cents < 50 ? t('budget.under1') : t('budget.approx', { euros: Math.round(cents / 100) })

/** Budget als Topf von oben. Alle Beträge sind gerundete Schätzungen. */
export const BudgetRing = ({
  list,
  budget,
  compact = false,
}: {
  list: ShoppingList
  budget: Cents
  compact?: boolean
}) => {
  const [open, setOpen] = useState(false)
  const detailsId = useId()
  const { total, unpriced } = list.totals
  const { level, fill, euros, overEuros } = budgetStatus(total, budget)
  const message =
    level === 'over'
      ? overEuros > 0
        ? t('budget.over', { euros: overEuros })
        : t('budget.justOver')
      : level === 'tight'
        ? t('budget.tight')
        : total === 0
          ? t('budget.none')
          : t('budget.ok')
  const color = level === 'over' ? 'text-warn' : 'text-rim'
  const top = mostExpensive(list, 3)

  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={detailsId}
        className="flex items-center gap-4 rounded-2xl text-left"
        onClick={() => {
          setOpen(!open)
        }}
      >
        <span className={`relative block shrink-0 ${compact ? 'w-26 text-sm' : 'w-32'}`}>
          <svg viewBox="-1 0 122 100" aria-hidden="true" className={`block w-full ${color}`}>
            <g fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round">
              <path d="M10 38 Q2 38 2.5 50 Q2 62 10 62" />
              <path d="M110 38 Q118 38 117.5 50 Q118 62 110 62" />
            </g>
            <circle cx="60" cy="50" r={RADIUS} className="fill-raised stroke-line" strokeWidth="8" />
            {fill > 0 && (
              <circle
                cx="60"
                cy="50"
                r={RADIUS}
                fill="none"
                stroke="currentColor"
                strokeWidth="8"
                strokeDasharray={LENGTH}
                strokeDashoffset={LENGTH * (1 - fill)}
                transform="rotate(-90 60 50)"
                className="ring-fill"
              />
            )}
          </svg>
          <span className="absolute inset-0 flex flex-col items-center justify-center leading-tight tabular-nums">
            <span className="font-bold">{t('budget.approx', { euros })}</span>
            <span className={`text-muted ${compact ? 'text-xs' : 'text-sm'}`}>{t('budget.of', { budget: formatMoney(budget) })}</span>
          </span>
        </span>
        <span>
          <span className={`block font-semibold ${level === 'ok' ? '' : 'text-warn'}`}>{message}</span>
          {unpriced > 0 && <span className="block text-sm text-muted">{tn('budget.unpriced', unpriced)}</span>}
          <span className="mt-1 block text-sm text-rim underline underline-offset-4">{t('budget.details')}</span>
        </span>
      </button>
      <div id={detailsId} hidden={!open} className="mt-3 max-w-sm">
        {top.length > 0 && (
          <>
            <h2 className="font-semibold">{t('budget.top')}</h2>
            <ol className="mt-1">
              {top.map((line) => (
                <li key={line.ingredient.id} className="flex justify-between border-b border-line py-1.5">
                  <span>{line.product.name}</span>
                  <span className="text-muted tabular-nums">{approx(line.total ?? 0)}</span>
                </li>
              ))}
            </ol>
          </>
        )}
        <p className="mt-2 text-sm text-muted">{t('budget.note')}</p>
      </div>
    </div>
  )
}
