import type {
  Chain,
  Ingredient,
  ListState,
  OwnPrice,
  Plan,
  Product,
  ProductChoice,
  Profile,
  Recipe,
  ReportedPrice,
  StockItem,
  Store,
} from '../domain/types'

/**
 * Einziger Weg zu gespeicherten Daten. Die Oberfläche kennt nur diese
 * Schnittstellen, damit später eine Synchronisierung dahinter passt.
 */
export interface Repository<T, K = string> {
  get(key: K): Promise<T | undefined>
  list(): Promise<T[]>
  put(item: T): Promise<void>
  putMany(items: readonly T[]): Promise<void>
  remove(key: K): Promise<void>
}

export interface ProfileScoped<T, K = string> extends Repository<T, K> {
  listByProfile(profileId: string): Promise<T[]>
}

/** Preise bilden einen Verlauf: hinzufügen ja, überschreiben nein. */
export interface PriceHistory {
  add(price: OwnPrice): Promise<void>
  listByStore(storeId: string): Promise<OwnPrice[]>
  remove(id: string): Promise<void>
}

export interface Stock extends ProfileScoped<StockItem, [string, string]> {
  /** Ersetzt den Vorrat eines Profils in einem Schritt. */
  replace(profileId: string, amounts: ReadonlyMap<string, number>): Promise<void>
}

/** Kleine Merker der App, z. B. welche Woche offen ist. */
export interface Setting {
  id: string
  value: string
}

export interface Storage {
  settings: Repository<Setting>
  profiles: Repository<Profile>
  plans: ProfileScoped<Plan>
  recipes: Repository<Recipe>
  ingredients: Repository<Ingredient>
  /** Nur selbst angelegte Ketten, die mitgelieferten stehen in `seed/chains.json`. */
  chains: Repository<Chain>
  stores: Repository<Store>
  products: Repository<Product>
  productChoices: ProfileScoped<ProductChoice>
  prices: PriceHistory
  stock: Stock
  listStates: Repository<ListState>
  /** Zwischenspeicher fremder Daten (ODbL), getrennt von den Nutzerdaten. */
  external: { prices: Repository<ReportedPrice> }

  /** Alles in `work` wird ganz oder gar nicht gespeichert. */
  atomic<T>(work: () => Promise<T>): Promise<T>
  /** Führt `query` erneut aus, sobald sich gelesene Daten ändern. */
  watch<T>(query: () => Promise<T>, next: (value: T) => void, error: (e: unknown) => void): () => void
  clear(): Promise<void>
}
