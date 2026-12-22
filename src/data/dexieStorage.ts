import { Dexie, liveQuery, type EntityTable, type IndexableType, type Table } from 'dexie'
import {
  EQUIPMENT,
  type Chain,
  type Ingredient,
  type ListState,
  type OwnPrice,
  type Plan,
  type Profile,
  type Receipt,
  type Recipe,
  type StockItem,
  type Store,
} from '../domain/types'
import type { ProfileScoped, Repository, Setting, Storage } from './repository'

class PlannerDb extends Dexie {
  settings!: EntityTable<Setting, 'id'>
  profiles!: EntityTable<Profile, 'id'>
  plans!: EntityTable<Plan, 'id'>
  recipes!: EntityTable<Recipe, 'id'>
  ingredients!: EntityTable<Ingredient, 'id'>
  chains!: EntityTable<Chain, 'id'>
  stores!: EntityTable<Store, 'id'>
  prices!: EntityTable<OwnPrice, 'id'>
  stock!: Table<StockItem, [string, string]>
  listStates!: EntityTable<ListState, 'planId'>
  receipts!: EntityTable<Receipt, 'planId'>

  constructor(name: string) {
    super(name)
    this.version(1).stores({
      profiles: 'id',
      plans: 'id, profileId',
      recipes: 'id',
      ingredients: 'id',
      chains: 'id',
      stores: 'id',
      products: 'id, ingredientId, barcode',
      productChoices: 'id, profileId',
      prices: 'id, storeId, productId',
      stock: '[profileId+ingredientId], profileId',
      listStates: 'planId',
      ext_prices: 'id, productId',
    })
    this.version(2).stores({ settings: 'id' })
    this.version(3).stores({
      products: null,
      productChoices: null,
      ext_prices: null,
      prices: 'id, storeId, ingredientId',
      receipts: 'planId, storeId',
    })
    // Vorher fragte die App nicht nach Geräten, leer hieß also "unbekannt".
    this.version(4).upgrade((tx) =>
      tx
        .table<Profile>('profiles')
        .toCollection()
        .modify((p) => {
          p.equipment = [...EQUIPMENT]
        }),
    )
  }
}

const repository = <T, K extends IndexableType>(table: unknown): Repository<T, K> => {
  const t = table as Table<T, K>
  return {
    get: async (key) => t.get(key),
    list: async () => t.toArray(),
    put: async (item) => void (await t.put(item)),
    putMany: async (items) => void (await t.bulkPut([...items])),
    remove: async (key) => t.delete(key),
  }
}

const profileScoped = <T, K extends IndexableType>(table: unknown): ProfileScoped<T, K> => ({
  ...repository<T, K>(table),
  listByProfile: async (profileId) =>
    (table as Table<T, K>).where('profileId').equals(profileId).toArray(),
})

export const createDexieStorage = (name = 'wochenplaner'): Storage => {
  const db = new PlannerDb(name)
  return {
    settings: repository(db.settings),
    profiles: repository(db.profiles),
    plans: profileScoped(db.plans),
    recipes: repository(db.recipes),
    ingredients: repository(db.ingredients),
    chains: repository(db.chains),
    stores: repository(db.stores),
    prices: {
      add: async (price) => void (await db.prices.add(price)),
      list: async () => db.prices.toArray(),
      listByStore: async (storeId) => db.prices.where('storeId').equals(storeId).toArray(),
      listByIngredient: async (id) => db.prices.where('ingredientId').equals(id).toArray(),
      remove: async (id) => db.prices.delete(id),
    },
    stock: {
      ...profileScoped<StockItem, [string, string]>(db.stock),
      replace: async (profileId, amounts) => {
        await db.transaction('rw', db.stock, async () => {
          await db.stock.where('profileId').equals(profileId).delete()
          await db.stock.bulkPut(
            [...amounts].map(([ingredientId, amount]) => ({ profileId, ingredientId, amount })),
          )
        })
      },
    },
    listStates: repository(db.listStates),
    receipts: {
      ...repository<Receipt, string>(db.receipts),
      listByStore: async (storeId) => db.receipts.where('storeId').equals(storeId).toArray(),
    },
    atomic: async (work) => db.transaction('rw', db.tables, work),
    watch: (query, next, error) => {
      const subscription = liveQuery(query).subscribe({ next, error })
      return () => {
        subscription.unsubscribe()
      }
    },
    clear: async () => {
      await db.transaction('rw', db.tables, async () => {
        for (const table of db.tables) await table.clear()
      })
    },
  }
}
