import { copyPlan, planUses, swapInPlan, swapInRecipe } from '../domain/planEdit'
import type { IsoDate, Plan, Profile, Swap } from '../domain/types'
import type { Storage } from './repository'

/** Eigene Zufalls-ID, weil `crypto.randomUUID` ohne HTTPS fehlt. */
export const newId = (): string =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('')

/** Ändert den gespeicherten Stand, damit schnelle Tipps einander nicht überschreiben. */
export const updatePlan = (storage: Storage, planId: string, change: (plan: Plan) => Plan): Promise<void> =>
  storage.atomic(async () => {
    const plan = await storage.plans.get(planId)
    if (plan) await storage.plans.put(change(plan))
  })

export const openPlan = (storage: Storage, planId: string): Promise<void> =>
  storage.settings.put({ id: 'activePlan', value: planId })

export const activePlan = async (storage: Storage): Promise<Plan | null> => {
  const id = (await storage.settings.get('activePlan'))?.value
  const plan = id === undefined ? undefined : await storage.plans.get(id)
  if (plan && !plan.isTemplate) return plan
  return (await storage.plans.list()).find((p) => !p.isTemplate) ?? null
}

export type NewPlan = Pick<Plan, 'name' | 'start' | 'end' | 'meals' | 'shoppingDate' | 'budget'>

/** Legt eine leere Woche an und öffnet sie. Ohne Profil entsteht dabei das erste. */
export const createPlan = (storage: Storage, values: NewPlan, firstProfile: Omit<Profile, 'id'>): Promise<void> =>
  storage.atomic(async () => {
    const current = await activePlan(storage)
    let profileId = current?.profileId ?? (await storage.profiles.list())[0]?.id
    if (profileId === undefined) {
      profileId = newId()
      await storage.profiles.put({ ...firstProfile, id: profileId })
    }
    const profile = await storage.profiles.get(profileId)
    const id = newId()
    await storage.plans.put({
      ...values, id, profileId, storeId: profile?.homeStoreId ?? null, batches: [], slots: {}, snacks: [], isTemplate: false,
    })
    await openPlan(storage, id)
  })

export const saveCopy = (
  storage: Storage,
  source: Plan,
  target: { startDate: IsoDate; name: string; isTemplate: boolean },
): Promise<void> =>
  storage.atomic(async () => {
    const copy = copyPlan(source, { ...target, newId })
    await storage.plans.put(copy)
    if (!copy.isTemplate) await openPlan(storage, copy.id)
  })

/** Namen der Wochen und Vorlagen, die ein Rezept noch brauchen. */
export const recipeUsedIn = async (storage: Storage, recipeId: string): Promise<string[]> =>
  (await storage.plans.list()).filter((p) => p.batches.some((b) => b.recipeId === recipeId)).map((p) => p.name)

export const ingredientUsedIn = async (storage: Storage, ingredientId: string): Promise<string[]> => {
  const [recipes, plans] = await Promise.all([storage.recipes.list(), storage.plans.list()])
  return [
    ...recipes.filter((r) => r.items.some((i) => i.ingredientId === ingredientId)).map((r) => r.name),
    ...plans.filter((p) => planUses(p, ingredientId)).map((p) => p.name),
  ]
}

/** Löscht nur, was nirgends gebraucht wird. Meldet, ob gelöscht wurde. */
export const removeRecipe = (storage: Storage, id: string): Promise<boolean> =>
  storage.atomic(async () => {
    if ((await recipeUsedIn(storage, id)).length > 0) return false
    await storage.recipes.remove(id)
    return true
  })

export const removeIngredient = (storage: Storage, id: string): Promise<boolean> =>
  storage.atomic(async () => {
    if ((await ingredientUsedIn(storage, id)).length > 0) return false
    await storage.ingredients.remove(id)
    return true
  })

/** Tauscht eine Zutat in allen Rezepten, Wochen und Vorlagen. */
export const swapEverywhere = (storage: Storage, swap: Swap): Promise<void> =>
  storage.atomic(async () => {
    await storage.recipes.putMany((await storage.recipes.list()).map((r) => swapInRecipe(r, swap)))
    await storage.plans.putMany((await storage.plans.list()).map((p) => swapInPlan(p, swap)))
  })
