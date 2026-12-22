import type { Ingredient, Recipe } from '../domain/types'
import type { DemoData } from '../seed'
import { openPlan } from './actions'
import type { Storage } from './repository'

const addMissing = async <T extends { id: string }>(
  repo: { get(id: string): Promise<T | undefined>; put(item: T): Promise<void> },
  items: readonly T[],
) => {
  for (const item of items) if (!(await repo.get(item.id))) await repo.put(item)
}

/** Bei neuen mitgelieferten Einträgen erhöhen. Gelöschte kommen sonst nicht zurück. */
const VERSIONS = { ingredients: '1', recipes: '2' }

/** Legt mitgelieferte Zutaten und Rezepte einmalig an, ohne vorhandene zu ersetzen. */
export const ensureStarter = (
  storage: Storage,
  starter: { ingredients: readonly Ingredient[]; recipes: readonly Recipe[] },
): Promise<void> =>
  storage.atomic(async () => {
    const isDone = async (id: keyof typeof VERSIONS) => (await storage.settings.get(id))?.value === VERSIONS[id]
    const done = (id: keyof typeof VERSIONS) => storage.settings.put({ id, value: VERSIONS[id] })
    if (!(await isDone('ingredients'))) {
      await addMissing(storage.ingredients, starter.ingredients)
      await done('ingredients')
    }
    if (!(await isDone('recipes'))) {
      // Ab Version 1 waren alle Rezepte schon einmal da, Gelöschtes bleibt gelöscht.
      if (!(await storage.settings.get('recipes'))) await addMissing(storage.recipes, starter.recipes)
      // Frühere Fassungen kannten die Rezepte noch ohne Zubereitung oder ohne Geräte.
      for (const { id, steps, needs } of starter.recipes) {
        const saved = await storage.recipes.get(id)
        if (!saved) continue
        await storage.recipes.put({ ...saved, steps: saved.steps.length === 0 ? steps : saved.steps, needs: saved.needs ?? needs ?? [] })
      }
      await done('recipes')
    }
  })

/** Legt die Beispielwoche an und öffnet sie. Vorhandene Einträge bleiben unverändert. */
export const seedDemo = (storage: Storage, demo: DemoData): Promise<void> =>
  storage.atomic(async () => {
    await addMissing(storage.stores, demo.stores)
    await addMissing(storage.ingredients, demo.ingredients)
    await addMissing(storage.recipes, demo.recipes)
    await addMissing(storage.profiles, [demo.profile])
    await addMissing(storage.plans, [demo.plan])
    await openPlan(storage, demo.plan.id)
  })
