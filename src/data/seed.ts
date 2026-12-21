import type { Ingredient } from '../domain/types'
import type { DemoData } from '../seed'
import type { Storage } from './repository'

const addMissing = async <T extends { id: string }>(
  repo: { get(id: string): Promise<T | undefined>; put(item: T): Promise<void> },
  items: readonly T[],
) => {
  for (const item of items) if (!(await repo.get(item.id))) await repo.put(item)
}

/** Bei neuen mitgelieferten Zutaten erhöhen. Gelöschte kommen sonst nicht zurück. */
const INGREDIENTS_VERSION = '1'

/** Legt die mitgelieferten Zutaten einmalig an, ohne vorhandene zu ändern. */
export const ensureIngredients = (storage: Storage, ingredients: readonly Ingredient[]): Promise<void> =>
  storage.atomic(async () => {
    if ((await storage.settings.get('ingredients'))?.value === INGREDIENTS_VERSION) return
    await addMissing(storage.ingredients, ingredients)
    await storage.settings.put({ id: 'ingredients', value: INGREDIENTS_VERSION })
  })

/** Legt die Beispielwoche an und öffnet sie. Vorhandene Einträge bleiben unverändert. */
export const seedDemo = (storage: Storage, demo: DemoData): Promise<void> =>
  storage.atomic(async () => {
    await addMissing(storage.stores, demo.stores)
    await addMissing(storage.ingredients, demo.ingredients)
    await addMissing(storage.recipes, demo.recipes)
    await addMissing(storage.profiles, [demo.profile])
    await addMissing(storage.plans, [demo.plan])
    await storage.settings.put({ id: 'activePlan', value: demo.plan.id })
  })
