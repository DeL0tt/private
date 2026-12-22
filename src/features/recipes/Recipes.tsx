import { useCallback, useId, useState } from 'react'
import { newId, recipeUsedIn, removeRecipe } from '../../data/actions'
import { exportRecipes } from '../../data/exportData'
import { localIsoDate } from '../../domain/dates'
import { byId, scaleItems } from '../../domain/demand'
import type { Ingredient, Recipe } from '../../domain/types'
import { t, tn } from '../../i18n'
import { Button, buttonClass, CheckGroup, ErrorText, fieldClass, NotFound, Ready, Stepper, TextField } from '../../ui/controls'
import { downloadFile } from '../../ui/download'
import { formatAmount } from '../../ui/format'
import { fromDraft, ItemsEditor, toDraft } from '../../ui/ItemsEditor'
import { go } from '../../ui/router'
import { loadIngredients, loadRecipes, storage, useSave, useWatch } from '../../ui/storage'
import { EQUIPMENT_OPTIONS } from '../settings/options'

export const RecipesPage = () => (
  <div className="max-w-2xl">
    <h1 className="text-3xl font-bold">{t('recipes.title')}</h1>
    <div className="mt-4 flex flex-wrap gap-3">
      <a href="#/recipes/new" className={buttonClass('primary')}>
        {t('recipes.new')}
      </a>
      <a href="#/import" className={buttonClass('plain')}>
        {t('import.title')}
      </a>
    </div>
    <Ready of={useWatch(loadRecipes)}>
      {(recipes) =>
        recipes.length === 0 ? (
          <p className="mt-6 text-lg text-muted">{t('recipes.empty')}</p>
        ) : (
          <>
            <ul className="mt-5">
              {recipes.map((r) => (
                <li key={r.id}>
                  <a
                    href={`#/recipes/${r.id}`}
                    className="flex min-h-14 items-center justify-between gap-4 border-b border-line py-2"
                  >
                    <span className="font-medium">{r.name}</span>
                    <span className="shrink-0 text-muted">{tn('portions', r.portions)}</span>
                  </a>
                </li>
              ))}
            </ul>
            <ExportRecipes ids={recipes.map((r) => r.id)} name={t('recipes.title')} label={t('recipes.exportAll')} />
          </>
        )
      }
    </Ready>
  </div>
)

const ExportRecipes = ({ ids, name, label }: { ids: string[]; name: string; label: string }) => {
  const { failed, save } = useSave()
  return (
    <div className="mt-5">
      <Button
        onClick={() => {
          save(
            exportRecipes(storage, ids, localIsoDate(new Date())).then((file) => {
              downloadFile(file, name)
            }),
          )
        }}
      >
        {label}
      </Button>
      {failed && <ErrorText>{t('app.saveError')}</ErrorText>}
    </div>
  )
}

const loadRecipe = async (id: string) => ({
  recipe: await storage.recipes.get(id),
  usedIn: await recipeUsedIn(storage, id),
  ingredients: byId(await loadIngredients()),
})

export const RecipePage = ({ id }: { id: string }) => (
  <Ready of={useWatch(useCallback(() => loadRecipe(id), [id]))}>
    {({ recipe, ingredients }) =>
      recipe ? <RecipeDetails recipe={recipe} ingredients={ingredients} /> : <NotFound back="/recipes" label={t('recipes.title')} />
    }
  </Ready>
)

const RecipeDetails = ({ recipe, ingredients }: { recipe: Recipe; ingredients: Map<string, Ingredient> }) => {
  const [portions, setPortions] = useState(recipe.portions)
  return (
    <article className="max-w-xl">
      <a href="#/recipes" className={`${buttonClass('quiet')} -ml-2`}>
        {t('recipes.title')}
      </a>
      <h1 className="text-3xl font-bold">{recipe.name}</h1>
      {recipe.needs && recipe.needs.length > 0 && (
        <p className="mt-1 text-muted">
          {t('recipes.needsList', { names: recipe.needs.map((e) => t(`equipment.${e}`)).join(', ') })}
        </p>
      )}
      <div className="mt-4">
        <Stepper label={t('recipes.portions')} value={portions} onValue={setPortions} />
      </div>
      <h2 className="mt-4 text-xl font-bold">{t('recipes.items')}</h2>
      <ul>
        {scaleItems(recipe.items, recipe.portions, portions).map(({ ingredientId, amount }) => {
          const ingredient = ingredients.get(ingredientId)
          return (
            ingredient && (
              <li key={ingredientId} className="flex justify-between gap-4 border-b border-line py-2">
                <span>{ingredient.name}</span>
                <span className="text-muted tabular-nums">
                  {amount === null ? t('items.toTaste') : formatAmount(amount, ingredient.unit)}
                </span>
              </li>
            )
          )
        })}
      </ul>
      <h2 className="mt-6 text-xl font-bold">{t('recipes.steps')}</h2>
      {recipe.steps.length === 0 ? (
        <p className="mt-1 text-muted">{t('recipes.noSteps')}</p>
      ) : (
        <ol className="mt-2 list-decimal space-y-2 pl-6 text-lg">
          {recipe.steps.map((step, i) => (
            <li key={i}>{step}</li>
          ))}
        </ol>
      )}
      <div className="mt-1 flex flex-wrap items-end gap-3">
        <a href={`#/recipes/${recipe.id}/edit`} className={`${buttonClass('plain')} mt-5`}>
          {t('action.edit')}
        </a>
        <ExportRecipes ids={[recipe.id]} name={recipe.name} label={t('action.export')} />
      </div>
    </article>
  )
}

export const RecipeEditPage = ({ id }: { id: string }) => (
  <Ready of={useWatch(useCallback(() => loadRecipe(id), [id]))}>
    {({ recipe, usedIn, ingredients }) =>
      recipe || id === 'new' ? (
        <RecipeForm recipe={recipe ?? null} usedIn={usedIn} ingredients={ingredients} />
      ) : (
        <NotFound back="/recipes" label={t('recipes.title')} />
      )
    }
  </Ready>
)

const RecipeForm = ({
  recipe,
  usedIn,
  ingredients,
}: {
  recipe: Recipe | null
  usedIn: string[]
  ingredients: Map<string, Ingredient>
}) => {
  const [name, setName] = useState(recipe?.name ?? '')
  const [portions, setPortions] = useState(recipe?.portions ?? 1)
  const [draft, setDraft] = useState(() => toDraft(recipe?.items ?? []))
  const [steps, setSteps] = useState(recipe?.steps.join('\n') ?? '')
  const [needs, setNeeds] = useState(recipe?.needs ?? [])
  const [error, setError] = useState<string | null>(null)
  const { failed, save } = useSave()
  const stepsId = useId()
  const back = recipe ? `/recipes/${recipe.id}` : '/recipes'
  return (
    <form
      noValidate
      className="max-w-xl space-y-5"
      onSubmit={(e) => {
        e.preventDefault()
        const result = fromDraft(draft, ingredients)
        if (!name.trim()) setError(t('error.name'))
        else if ('error' in result) setError(result.error)
        else if (result.items.length === 0) setError(t('error.items'))
        else {
          const id = recipe?.id ?? newId()
          const lines = steps.split('\n').map((s) => s.trim()).filter(Boolean)
          save(storage.recipes.put({ id, name: name.trim(), portions, items: result.items, steps: lines, needs }), () => {
            go(`/recipes/${id}`)
          })
        }
      }}
    >
      <h1 className="text-3xl font-bold">{t(recipe ? 'recipes.editTitle' : 'recipes.new')}</h1>
      <TextField label={t('recipes.name')} value={name} maxLength={80} onText={setName} />
      <Stepper label={t('recipes.portions')} value={portions} onValue={setPortions} />
      <section>
        <h2 className="font-medium">{t('recipes.items')}</h2>
        <ItemsEditor draft={draft} ingredients={ingredients} onChange={setDraft} />
      </section>
      <div>
        <label htmlFor={stepsId} className="font-medium">
          {t('recipes.steps')}
        </label>
        <p id={`${stepsId}-hint`} className="mb-1 text-sm text-muted">
          {t('recipes.stepsHint')}
        </p>
        <textarea
          id={stepsId}
          aria-describedby={`${stepsId}-hint`}
          rows={6}
          className={`${fieldClass} py-2`}
          value={steps}
          onChange={(e) => {
            setSteps(e.target.value)
          }}
        />
      </div>
      <CheckGroup label={t('recipes.needs')} options={EQUIPMENT_OPTIONS} values={needs} onValues={setNeeds} />
      {error && <ErrorText>{error}</ErrorText>}
      {failed && <ErrorText>{t('app.saveError')}</ErrorText>}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" look="primary">
          {t('action.save')}
        </Button>
        <a href={`#${back}`} className={buttonClass('plain')}>
          {t('action.cancel')}
        </a>
        {recipe && usedIn.length === 0 && (
          <Button
            look="warn"
            onClick={() => {
              save(removeRecipe(storage, recipe.id), () => {
                go('/recipes')
              })
            }}
          >
            {t('action.delete')}
          </Button>
        )}
      </div>
      {recipe && usedIn.length > 0 && (
        <p className="text-sm text-muted">{t('recipes.inUse', { names: [...new Set(usedIn)].join(', ') })}</p>
      )}
    </form>
  )
}
