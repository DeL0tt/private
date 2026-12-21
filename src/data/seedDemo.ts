import type { DemoData } from '../seed'
import type { Storage } from './repository'

/** Legt die Beispielwoche an. Vorhandene Einträge bleiben unverändert. */
export const seedDemo = async (storage: Storage, demo: DemoData): Promise<void> => {
  await storage.atomic(async () => {
    const addMissing = async <T extends { id: string }>(
      repo: { get(id: string): Promise<T | undefined>; put(item: T): Promise<void> },
      items: readonly T[],
    ) => {
      for (const item of items) if (!(await repo.get(item.id))) await repo.put(item)
    }
    await addMissing(storage.stores, demo.stores)
    await addMissing(storage.ingredients, demo.ingredients)
    await addMissing(storage.recipes, demo.recipes)
    await addMissing(storage.profiles, [demo.profile])
    await addMissing(storage.plans, [demo.plan])
  })
}
