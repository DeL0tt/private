import { lazy, Suspense, useEffect, useRef } from 'react'
import { ensureStarter } from './data/seed'
import { IngredientPage, IngredientsPage } from './features/ingredients/Ingredients'
import { ListPage } from './features/list/ListPage'
import { PlanPage } from './features/plan/PlanPage'
import { RecipeEditPage, RecipePage, RecipesPage } from './features/recipes/Recipes'
import { SettingsPage } from './features/settings/SettingsPage'
import { SetupPage } from './features/setup/SetupPage'
import { StockPage } from './features/stock/StockPage'
import { StoresPage } from './features/stores/StoresPage'
import { WeeksPage } from './features/weeks/WeeksPage'
import { t } from './i18n'
import { builtInIngredients, builtInRecipes } from './seed'
import { ErrorText } from './ui/controls'
import { usePath } from './ui/router'
import { storage, useSave } from './ui/storage'
import { UpdateNotice } from './ui/UpdateNotice'

// Die Dateiprüfung ist groß und wird selten gebraucht.
const ImportPage = lazy(async () => ({ default: (await import('./features/transfer/ImportPage')).ImportPage }))

const SECTIONS = ['plan', 'list', 'stock', 'recipes', 'ingredients'] as const

const Page = ({ path: [section, id, action] }: { path: string[] }) => {
  if (section === 'list') return <ListPage />
  if (section === 'stock') return <StockPage />
  if (section === 'stores') return <StoresPage />
  if (section === 'setup') return <SetupPage />
  if (section === 'settings') return <SettingsPage />
  if (section === 'import') {
    return (
      <Suspense fallback={<p role="status">{t('app.loading')}</p>}>
        <ImportPage />
      </Suspense>
    )
  }
  if (section === 'weeks') return <WeeksPage />
  if (section === 'ingredients') return id ? <IngredientPage key={id} id={id} /> : <IngredientsPage />
  if (section === 'recipes') {
    if (!id) return <RecipesPage />
    return id === 'new' || action === 'edit' ? <RecipeEditPage key={id} id={id} /> : <RecipePage key={id} id={id} />
  }
  return <PlanPage />
}

const pageTitle = (section: string | undefined): string => {
  if (section === 'stores' || section === 'weeks' || section === 'settings' || section === 'import') {
    return t(`${section}.title`)
  }
  if (section === 'setup') return t('setup.title')
  return t(`nav.${SECTIONS.find((s) => s === section) ?? 'plan'}`)
}

export const App = () => {
  const path = usePath()
  const main = useRef<HTMLElement>(null)
  const { failed, save } = useSave()
  const started = useRef(false)
  const address = path.join('/')
  const current = SECTIONS.find((s) => s === path[0]) ?? (path[0] === 'stores' ? 'list' : 'plan')

  useEffect(() => {
    document.title = t('app.title', { page: pageTitle(path[0]) })
  })

  useEffect(() => {
    if (!started.current) {
      started.current = true
      save(ensureStarter(storage, { ingredients: builtInIngredients, recipes: builtInRecipes }))
      return
    }
    // Nach einem Seitenwechsel oben beginnen, auch für Tastatur und Screenreader.
    main.current?.focus()
    window.scrollTo(0, 0)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- soll nur auf die Adresse reagieren
  }, [address])

  return (
    <div className="mx-auto max-w-6xl">
      <button
        type="button"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-20 focus:rounded-lg focus:bg-rim focus:px-4 focus:py-3 focus:font-semibold focus:text-on-rim"
        onClick={() => {
          main.current?.focus()
        }}
      >
        {t('nav.skip')}
      </button>
      <nav
        aria-label={t('nav.label')}
        className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-raised pb-[env(safe-area-inset-bottom)] md:static md:border-0 md:bg-transparent md:px-6 md:pt-4"
      >
        <ul className="flex md:gap-2">
          {SECTIONS.map((section) => (
            <li key={section} className="flex-1 md:flex-none">
              <a
                href={`#/${section}`}
                aria-current={section === current ? 'page' : undefined}
                className="flex min-h-14 items-center justify-center font-medium text-muted -outline-offset-4 aria-[current=page]:font-bold aria-[current=page]:text-rim aria-[current=page]:shadow-[inset_0_3px_0_var(--color-rim)] md:min-h-11 md:px-3 md:aria-[current=page]:shadow-[inset_0_-3px_0_var(--color-rim)]"
              >
                {t(`nav.${section}`)}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <main ref={main} tabIndex={-1} className="px-4 pt-5 pb-28 md:px-8 md:pb-16">
        <UpdateNotice />
        {failed && <ErrorText>{t('app.error')}</ErrorText>}
        <Page path={path} />
      </main>
    </div>
  )
}
