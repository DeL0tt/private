import { localIsoDate } from '../domain/dates'
import { receiptBasis } from '../domain/learning'
import { buyAll, stockAfter, undoStock } from '../domain/shopping'
import { copyPlan, planUses, swapInPlan, swapInRecipe } from '../domain/planEdit'
import type { Cents, Chain, Ingredient, IsoDate, ListState, Plan, Profile, Store, Swap } from '../domain/types'
import { emptyList, loadPlan, type PlanView } from './loadPlan'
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

/** Öffnet eine Woche und wechselt dabei zu ihrem Haushalt. */
export const openPlan = (storage: Storage, planId: string): Promise<void> =>
  storage.atomic(async () => {
    const plan = await storage.plans.get(planId)
    if (!plan) return
    await storage.settings.put({ id: 'activePlan', value: planId })
    await openProfile(storage, plan.profileId)
  })

export const openProfile = (storage: Storage, profileId: string): Promise<void> =>
  storage.settings.put({ id: 'activeProfile', value: profileId })

export const activeProfile = async (storage: Storage): Promise<Profile | null> => {
  const profiles = await storage.profiles.list()
  const id = (await storage.settings.get('activeProfile'))?.value
  const byProfile = profiles.find((p) => p.id === id)
  if (byProfile) return byProfile
  // Vor Etappe 5 war nur die offene Woche gemerkt.
  const planId = (await storage.settings.get('activePlan'))?.value
  const plan = planId === undefined ? undefined : await storage.plans.get(planId)
  return profiles.find((p) => p.id === plan?.profileId) ?? profiles[0] ?? null
}

/** Die offene Woche des aktiven Haushalts, sonst seine neueste. */
export const activePlan = async (storage: Storage): Promise<Plan | null> => {
  const profile = await activeProfile(storage)
  if (!profile) return null
  const id = (await storage.settings.get('activePlan'))?.value
  const weeks = (await storage.plans.listByProfile(profile.id)).filter((p) => !p.isTemplate)
  weeks.sort((a, b) => b.start.date.localeCompare(a.start.date))
  return weeks.find((p) => p.id === id) ?? weeks[0] ?? null
}

export type NewPlan = Pick<Plan, 'name' | 'start' | 'end' | 'meals' | 'shoppingDate' | 'budget'>

/** Legt für den aktiven Haushalt eine leere Woche an und öffnet sie. */
export const createPlan = (storage: Storage, values: NewPlan): Promise<void> =>
  storage.atomic(async () => {
    const profile = await activeProfile(storage)
    if (!profile) throw new Error('Kein Haushalt angelegt')
    const id = newId()
    await storage.plans.put({
      ...values, id, profileId: profile.id, storeId: profile.homeStoreId, batches: [], slots: {}, snacks: [], isTemplate: false,
    })
    await openPlan(storage, id)
  })

/** Schließt die Einrichtung ab: Haushalt, auf Wunsch ein neuer Markt, erste Woche. */
export const setUp = (
  storage: Storage,
  { profile, plan, newStore }: { profile: Profile; plan: NewPlan; newStore: { store: Store; ownChain: Chain | null } | null },
): Promise<void> =>
  storage.atomic(async () => {
    if (newStore) await saveStore(storage, newStore.store, newStore.ownChain)
    await storage.profiles.put(newStore ? { ...profile, homeStoreId: newStore.store.id } : profile)
    await openProfile(storage, profile.id)
    await createPlan(storage, plan)
  })

/** Löscht einen Haushalt samt Wochen, Listen und Vorrat. Gelerntes über Märkte bleibt. */
export const removeProfile = (storage: Storage, id: string): Promise<void> =>
  storage.atomic(async () => {
    for (const plan of await storage.plans.listByProfile(id)) {
      await storage.listStates.remove(plan.id)
      await storage.plans.remove(plan.id)
    }
    await storage.stock.replace(id, new Map())
    await storage.profiles.remove(id)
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

export const inStock = async (storage: Storage, ingredientId: string): Promise<boolean> =>
  (await storage.stock.list()).some((s) => s.ingredientId === ingredientId)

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
    if (await inStock(storage, id)) return false
    for (const price of await storage.prices.listByIngredient(id)) await storage.prices.remove(price.id)
    await storage.ingredients.remove(id)
    return true
  })

/** Tauscht eine Zutat in allen Rezepten, Wochen und Vorlagen. */
export const swapEverywhere = (storage: Storage, swap: Swap): Promise<void> =>
  storage.atomic(async () => {
    await storage.recipes.putMany((await storage.recipes.list()).map((r) => swapInRecipe(r, swap)))
    await storage.plans.putMany((await storage.plans.list()).map((p) => swapInPlan(p, swap)))
  })

export const updateList = (
  storage: Storage,
  planId: string,
  change: (state: ListState) => ListState,
): Promise<void> =>
  storage.atomic(async () => {
    await storage.listStates.put(change((await storage.listStates.get(planId)) ?? emptyList(planId)))
  })

/** Übernimmt gekaufte Mengen in den Vorrat und zieht ab, was der Plan verbraucht. */
export const completeShopping = (
  storage: Storage,
  planId: string,
  today: IsoDate,
  everythingBought: boolean,
  receiptTotal: Cents | null = null,
): Promise<void> =>
  storage.atomic(async () => {
    const view = await loadPlan(storage, planId)
    if (!view || view.state.completed) return
    const { demand, ingredients, stock, list, state, profile } = view
    const bought = everythingBought ? buyAll(list, state.bought) : state.bought
    const after = stockAfter({ demand, ingredients, stock, bought })
    await storage.stock.replace(profile.id, after)
    // Der Markt steht jetzt fest, auch wenn sich der Stammmarkt später ändert.
    if (view.store) await storage.plans.put({ ...view.plan, storeId: view.store.id })
    await putReceipt(storage, view, bought, today, receiptTotal)
    await storage.listStates.put({
      ...state,
      bought,
      completed: {
        date: today,
        stockBefore: Object.fromEntries(stock),
        stockAfter: Object.fromEntries(after),
      },
    })
  })

const putReceipt = async (
  storage: Storage,
  { plan, store, state, ingredients, input }: PlanView,
  bought: ListState['bought'],
  date: IsoDate,
  total: Cents | null,
): Promise<void> => {
  if (total === null || !store) return storage.receipts.remove(plan.id)
  await storage.receipts.put({
    ...receiptBasis(bought, state.customItems, ingredients, input.prices),
    planId: plan.id,
    storeId: store.id,
    date,
    total,
  })
}

/** Trägt die Kassensumme nach oder ändert sie. `null` entfernt sie. */
export const saveReceipt = (storage: Storage, planId: string, total: Cents | null): Promise<void> =>
  storage.atomic(async () => {
    const view = await loadPlan(storage, planId)
    if (view?.state.completed) await putReceipt(storage, view, view.state.bought, view.state.completed.date, total)
  })

/** Vergisst alles, was die App aus den Kassensummen eines Markts gelernt hat. */
export const forgetReceipts = (storage: Storage, storeId: string): Promise<void> =>
  storage.atomic(async () => {
    for (const receipt of await storage.receipts.listByStore(storeId)) await storage.receipts.remove(receipt.planId)
  })

export const addOwnPrice = (
  storage: Storage,
  ingredient: Ingredient,
  storeId: string,
  cents: Cents,
  now: Date,
): Promise<void> =>
  storage.prices.add({
    id: newId(),
    ingredientId: ingredient.id,
    storeId,
    cents,
    packSize: ingredient.packSize,
    date: localIsoDate(now),
    createdAt: now.toISOString(),
  })

export const reopenShopping = (storage: Storage, planId: string): Promise<void> =>
  storage.atomic(async () => {
    const [plan, state] = [await storage.plans.get(planId), await storage.listStates.get(planId)]
    if (!plan || !state?.completed) return
    const current = await storage.stock.listByProfile(plan.profileId)
    await storage.stock.replace(
      plan.profileId,
      undoStock(new Map(current.map((s) => [s.ingredientId, s.amount])), state.completed),
    )
    await storage.listStates.put({ ...state, completed: null })
  })

/** Speichert einen Markt, bei Bedarf samt selbst angelegter Kette. Der erste wird Stammmarkt. */
export const saveStore = (storage: Storage, store: Store, ownChain: Chain | null): Promise<void> =>
  storage.atomic(async () => {
    if (ownChain) await storage.chains.put(ownChain)
    const isFirst = (await storage.stores.list()).length === 0
    await storage.stores.put(store)
    if (isFirst) {
      const profiles = await storage.profiles.list()
      await storage.profiles.putMany(profiles.map((p) => ({ ...p, homeStoreId: store.id })))
    }
    await removeUnusedChains(storage)
  })

const removeUnusedChains = async (storage: Storage) => {
  const used = new Set((await storage.stores.list()).map((s) => s.chainId))
  for (const chain of await storage.chains.list()) if (!used.has(chain.id)) await storage.chains.remove(chain.id)
}

/** Löscht einen Markt samt seinen Preisen und Kassensummen und löst alle Verweise darauf. */
export const removeStore = (storage: Storage, id: string): Promise<void> =>
  storage.atomic(async () => {
    for (const price of await storage.prices.listByStore(id)) await storage.prices.remove(price.id)
    for (const receipt of await storage.receipts.listByStore(id)) await storage.receipts.remove(receipt.planId)
    const [plans, profiles] = [await storage.plans.list(), await storage.profiles.list()]
    await storage.plans.putMany(plans.filter((p) => p.storeId === id).map((p) => ({ ...p, storeId: null })))
    await storage.profiles.putMany(
      profiles.filter((p) => p.homeStoreId === id).map((p) => ({ ...p, homeStoreId: null })),
    )
    await storage.stores.remove(id)
    await removeUnusedChains(storage)
  })
