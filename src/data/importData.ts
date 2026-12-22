import type { ListState, Plan, Profile } from '../domain/types'
import { activeProfile, newId, openPlan } from './actions'
import type { TransferFile } from './exportData'
import { emptyList } from './loadPlan'
import type { Repository, Storage } from './repository'
import { isNewer, transferSchema } from './transferSchema'

export const MAX_FILE_BYTES = 20_000_000

export type ImportProblem = 'unreadable' | 'newer' | 'incomplete' | 'units'

export const parseFile = (text: string): { file: TransferFile } | { problem: ImportProblem } => {
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    return { problem: 'unreadable' }
  }
  if (isNewer(json)) return { problem: 'newer' }
  const result = transferSchema.safeParse(json)
  return result.success ? { file: result.data } : { problem: 'unreadable' }
}

export const KINDS = ['profile', 'week', 'recipe', 'ingredient', 'store', 'price', 'receipt'] as const
export type Kind = (typeof KINDS)[number]

interface Change {
  kind: Kind
  /** `different` heißt: Es gibt den Eintrag schon mit anderem Inhalt. */
  state: 'new' | 'same' | 'different'
  name: string
  write: () => Promise<void>
}

export interface ImportPreview {
  changes: Pick<Change, 'kind' | 'state' | 'name'>[]
}

/** Vergleicht unabhängig von der Reihenfolge der Felder. */
const canonical = (value: unknown): string =>
  JSON.stringify(value, (_, v: unknown) =>
    v !== null && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
      : v,
  )
const compare = (mine: unknown, theirs: unknown): Change['state'] =>
  mine === undefined ? 'new' : canonical(mine) === canonical(theirs) ? 'same' : 'different'

/** Geteilte Wochen gehören dem Empfänger und kommen immer zusätzlich dazu. */
const adoptWeeks = async (storage: Storage, file: TransferFile, profileId: string): Promise<TransferFile> => {
  if (file.kind === 'backup') return file
  const ids = new Map<string, string>()
  for (const { id } of file.plans) ids.set(id, (await storage.plans.get(id)) ? newId() : id)
  const own = (id: string) => ids.get(id) ?? id
  return {
    ...file,
    // Eine geteilte Datei darf nichts über Haushalte, Märkte und Preise ändern.
    profiles: [], stock: [], chains: [], stores: [], prices: [], receipts: [],
    activePlan: file.activePlan && own(file.activePlan),
    plans: file.plans.map((p) => ({ ...p, id: own(p.id), profileId, storeId: null })),
    lists: file.lists.map((l) => ({ ...l, planId: own(l.planId), completed: null })),
  }
}

const findProblem = async (
  storage: Storage,
  file: TransferFile,
  chainIds: readonly string[],
  target: string,
): Promise<ImportProblem | null> => {
  const mine = await storage.ingredients.list()
  if (file.ingredients.some((i) => mine.some((m) => m.id === i.id && m.unit !== i.unit))) return 'units'
  const all = async (repo: { list(): Promise<{ id: string }[]> }, theirs: { id: string }[]) =>
    new Set([...(await repo.list()), ...theirs].map((x) => x.id))
  const ingredients = await all(storage.ingredients, file.ingredients)
  const recipes = await all(storage.recipes, file.recipes)
  const stores = await all(storage.stores, file.stores)
  const chains = new Set([...chainIds, ...(await all(storage.chains, file.chains))])
  const profiles = (await all(storage.profiles, file.profiles)).add(target)
  const plans = await all(storage.plans, file.plans)
  const items = (list: { ingredientId: string }[]) => list.every((i) => ingredients.has(i.ingredientId))
  const store = (id: string | null) => id === null || stores.has(id)
  const complete =
    file.recipes.every((r) => items(r.items)) &&
    file.stores.every((s) => chains.has(s.chainId)) &&
    file.profiles.every((p) => store(p.homeStoreId)) &&
    file.stock.every((s) => profiles.has(s.profileId)) &&
    file.lists.every((l) => plans.has(l.planId)) &&
    items(file.stock) &&
    items(file.prices) &&
    [...file.prices, ...file.receipts].every((x) => store(x.storeId)) &&
    file.plans.every(
      (p) =>
        profiles.has(p.profileId) &&
        store(p.storeId) &&
        items(p.snacks) &&
        p.batches.every((b) => recipes.has(b.recipeId) && b.swaps.every((s) => ingredients.has(s.to))) &&
        Object.values(p.slots).every((e) => e?.kind !== 'simple' || items(e.items)),
    )
  return complete ? null : 'incomplete'
}

const collectChanges = async (storage: Storage, file: TransferFile): Promise<Change[]> => {
  const changes: Change[] = []
  const simple = async <T>(kind: Kind, repo: Repository<T>, items: readonly T[], key: (x: T) => string, name: (x: T) => string) => {
    for (const item of items) {
      changes.push({
        kind,
        name: name(item),
        state: compare(await repo.get(key(item)), item),
        write: () => repo.put(item),
      })
    }
  }
  // Haushalt und Vorrat gehören zusammen, ebenso Woche und Liste. Sonst mischten sich alter und neuer Stand.
  for (const profile of file.profiles) {
    const mine = await storage.profiles.get(profile.id)
    const pack = (p: Profile, stock: { ingredientId: string; amount: number }[]) => ({
      p,
      stock: Object.fromEntries(stock.map((s) => [s.ingredientId, s.amount])),
    })
    const theirs = pack(profile, file.stock.filter((s) => s.profileId === profile.id))
    changes.push({
      kind: 'profile',
      name: profile.name,
      state: compare(mine && pack(mine, await storage.stock.listByProfile(profile.id)), theirs),
      write: async () => {
        await storage.profiles.put(profile)
        await storage.stock.replace(profile.id, new Map(Object.entries(theirs.stock)))
      },
    })
  }
  for (const plan of file.plans) {
    const mine = await storage.plans.get(plan.id)
    const pack = (p: Plan, list: ListState | undefined) => ({ p, list: list ?? emptyList(p.id) })
    const theirs = pack(plan, file.lists.find((l) => l.planId === plan.id))
    changes.push({
      kind: 'week',
      name: plan.name,
      state: compare(mine && pack(mine, await storage.listStates.get(plan.id)), theirs),
      write: async () => {
        await storage.plans.put(plan)
        await storage.listStates.put(theirs.list)
      },
    })
  }
  await simple('recipe', storage.recipes, file.recipes, (r) => r.id, (r) => r.name)
  await simple('ingredient', storage.ingredients, file.ingredients, (i) => i.id, (i) => i.name)
  await simple('store', storage.stores, file.stores, (s) => s.id, (s) => s.name)
  await simple('receipt', storage.receipts, file.receipts, (r) => r.planId, (r) => r.date)
  // Preise bilden einen Verlauf, vorhandene ändern sich nie.
  const known = new Set((await storage.prices.list()).map((p) => p.id))
  for (const price of file.prices) {
    changes.push({
      kind: 'price',
      name: price.date,
      state: known.has(price.id) ? 'same' : 'new',
      write: () => storage.prices.add(price),
    })
  }
  return changes
}

interface Target {
  /** Mitgelieferte Ketten stehen nicht in der Datenbank. */
  chainIds: readonly string[]
  /** Entsteht nur, wenn eine geteilte Woche auf ein leeres Gerät kommt. */
  newProfile: Profile
}

const prepare = async (storage: Storage, original: TransferFile, { chainIds, newProfile }: Target) => {
  const current = await activeProfile(storage)
  const target = current?.id ?? newProfile.id
  const file = await adoptWeeks(storage, original, target)
  const problem = await findProblem(storage, file, chainIds, file.kind === 'share' ? target : '')
  return { file, problem, isEmpty: current === null }
}

export const previewImport = (
  storage: Storage,
  original: TransferFile,
  target: Target,
): Promise<ImportPreview | { problem: ImportProblem }> =>
  storage.atomic(async () => {
    const { file, problem } = await prepare(storage, original, target)
    if (problem) return { problem }
    return { changes: (await collectChanges(storage, file)).map(({ kind, state, name }) => ({ kind, state, name })) }
  })

/** Übernimmt Neues. Abweichende Einträge ersetzt nur `replace`, gelöscht wird nie etwas. */
export const applyImport = (
  storage: Storage,
  original: TransferFile,
  target: Target,
  replace: boolean,
): Promise<void> =>
  storage.atomic(async () => {
    const { file, problem, isEmpty } = await prepare(storage, original, target)
    if (problem) throw new Error(problem)
    const changes = await collectChanges(storage, file)
    if (file.kind === 'share' && isEmpty && file.plans.length > 0) await storage.profiles.put(target.newProfile)
    for (const chain of file.chains) if (replace || !(await storage.chains.get(chain.id))) await storage.chains.put(chain)
    for (const { state, write } of changes) if (state === 'new' || (replace && state === 'different')) await write()
    if (file.activePlan && (isEmpty || file.kind === 'share')) await openPlan(storage, file.activePlan)
  })
