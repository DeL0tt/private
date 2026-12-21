import type { ShoppingLine } from '../../domain/shopping'
import { DEPARTMENTS } from '../../domain/types'
import { t } from '../../i18n'
import { BudgetRing } from '../../ui/BudgetRing'
import { Ready } from '../../ui/controls'
import { formatAmount } from '../../ui/format'
import { EmptyPlan } from '../plan/PlanPage'
import { usePlanView } from '../plan/usePlanView'

const packText = ({ ingredient, product, packs }: ShoppingLine): string =>
  t('list.packs', {
    count: packs,
    size:
      ingredient.unit === 'piece' && ingredient.packLabel && product.packSize === 1
        ? ingredient.packLabel
        : formatAmount(product.packSize, ingredient.unit),
  })

export const ListPage = () => (
  <Ready of={usePlanView()}>
    {(view) =>
      view ? (
        <div className="max-w-xl">
          <h1 className="mb-4 text-3xl font-bold">{t('list.title')}</h1>
          <BudgetRing list={view.list} budget={view.plan.budget} />
          {view.list.lines.length === 0 && <p className="mt-6 text-lg text-muted">{t('list.empty')}</p>}
          {DEPARTMENTS.map((department) => {
            const lines = view.list.lines.filter((l) => l.ingredient.department === department)
            return (
              lines.length > 0 && (
                <section key={department} className="mt-6">
                  <h2 className="text-lg font-bold">{t(`department.${department}`)}</h2>
                  <ul>
                    {lines.map((line) => (
                      <li key={line.ingredient.id} className="flex justify-between gap-4 border-b border-line py-3">
                        <span>{line.product.name}</span>
                        <span className="text-muted tabular-nums">{packText(line)}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )
            )
          })}
          {view.list.covered.length > 0 && (
            <section className="mt-6">
              <h2 className="text-lg font-bold">{t('list.covered')}</h2>
              <p className="text-muted">{view.list.covered.map((l) => l.ingredient.name).join(', ')}</p>
            </section>
          )}
        </div>
      ) : (
        <EmptyPlan />
      )
    }
  </Ready>
)
