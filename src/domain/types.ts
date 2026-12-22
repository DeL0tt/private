/** Geld ist immer eine ganze Zahl in Cent. */
export type Cents = number
/** Kalendertag als "JJJJ-MM-TT", ohne Uhrzeit und Zeitzone. */
export type IsoDate = string

export type Unit = 'g' | 'ml' | 'piece'

export const MEALS = ['breakfast', 'lunch', 'dinner'] as const
export type Meal = (typeof MEALS)[number]

export const DEPARTMENTS = [
  'produce',
  'bakery',
  'meat',
  'dairy',
  'dry',
  'canned',
  'frozen',
  'drinks',
  'other',
] as const
/** Reihenfolge wie beim üblichen Weg durch den Markt. */
export type Department = (typeof DEPARTMENTS)[number]

/** Die 14 kennzeichnungspflichtigen Allergene der EU. */
export const ALLERGENS = [
  'gluten',
  'crustaceans',
  'eggs',
  'fish',
  'peanuts',
  'soy',
  'milk',
  'nuts',
  'celery',
  'mustard',
  'sesame',
  'sulphites',
  'lupin',
  'molluscs',
] as const
export type Allergen = (typeof ALLERGENS)[number]

export const DIETS = ['all', 'pescetarian', 'vegetarian', 'vegan'] as const
export type Diet = (typeof DIETS)[number]
export const ORIGINS = ['plant', 'animalProduct', 'fish', 'meat'] as const
export type Origin = (typeof ORIGINS)[number]

export const EQUIPMENT = ['stove', 'oven', 'microwave', 'blender'] as const
export type Equipment = (typeof EQUIPMENT)[number]

export interface Ingredient {
  id: string
  name: string
  unit: Unit
  /** Inhalt einer Packung in `unit`. */
  packSize: number
  /** Name der Packung, z. B. "Dose". */
  packLabel?: string
  department: Department
  storable: boolean
  /** Gilt als vorhanden und kommt nie auf die Einkaufsliste, z. B. Öl. */
  alwaysAvailable: boolean
  estimatedPrice: Cents | null
  origin: Origin
  /** `null` heißt: Es wurde noch nichts eingetragen. Das ist nicht dasselbe wie "keine". */
  allergens: Allergen[] | null
}

export interface RecipeItem {
  ingredientId: string
  /** `null` heißt "nach Geschmack", nur sinnvoll bei `alwaysAvailable`. */
  amount: number | null
}

export interface Recipe {
  id: string
  name: string
  portions: number
  items: RecipeItem[]
  steps: string[]
  /** Nötige Geräte. Fehlt das Feld, ist nichts eingetragen. */
  needs?: Equipment[]
}

export interface SlotRef {
  date: IsoDate
  meal: Meal
}
export type SlotKey = `${IsoDate}:${Meal}`

/** Tausch einer Zutat. `factor` rechnet die Menge um, z. B. 0,5 für halb so viel. */
export interface Swap {
  from: string
  to: string
  factor: number
}

/** Ein Kochvorgang. Nur er verbraucht Zutaten, die Felder verteilen bloß die Portionen. */
export interface CookBatch {
  id: string
  recipeId: string
  cookedAt: SlotRef
  portions: number
  swaps: Swap[]
}

export type SlotEntry =
  | { kind: 'batch'; batchId: string; portions: number }
  | { kind: 'simple'; name: string; items: RecipeItem[] }
  | { kind: 'out' }

export interface Plan {
  id: string
  profileId: string
  name: string
  start: SlotRef
  end: SlotRef
  /** Mahlzeiten, die im Zeitraum selbst versorgt werden. */
  meals: Meal[]
  shoppingDate: IsoDate
  budget: Cents
  storeId: string | null
  batches: CookBatch[]
  slots: Partial<Record<SlotKey, SlotEntry>>
  snacks: RecipeItem[]
  isTemplate: boolean
}

export interface Profile {
  id: string
  name: string
  persons: number
  budget: Cents
  diet: Diet
  allergies: Allergen[]
  dislikes: string[]
  equipment: Equipment[]
  homeStoreId: string | null
}

export interface Chain {
  id: string
  name: string
}

export interface Store {
  id: string
  chainId: string
  name: string
}

/** Selbst erfasster Preis einer Packung. Wird nie überschrieben, neue Preise kommen dazu. */
export interface OwnPrice {
  id: string
  ingredientId: string
  storeId: string
  cents: Cents
  /** Packungsgröße bei der Erfassung. */
  packSize: number
  date: IsoDate
  /** Zeitstempel, der neueste Preis gilt. */
  createdAt: string
}

/** Kassensumme eines Einkaufs, höchstens eine je Plan. */
export interface Receipt {
  planId: string
  storeId: string
  date: IsoDate
  total: Cents
  /** Schätzpreise des Gekauften ohne gelernten Faktor. */
  estimated: Cents
  /** Gekauftes mit eigenem Preis und eigene Posten. */
  known: Cents
  /** Gekaufte Posten ohne jeden Preis. */
  unpriced: number
}

export interface StockItem {
  profileId: string
  ingredientId: string
  amount: number
}

export interface CustomItem {
  id: string
  name: string
  packs: number
  cents: Cents | null
  department: Department
}

/** Mengen je Zutat in deren Einheit. */
export type Amounts = Record<string, number>

/** Was auf der Liste eines Plans abgehakt oder ergänzt wurde. */
export interface ListState {
  planId: string
  /**
   * Abgehakte Mengen je Zutat, für eigene Posten je `customKey`. Mit Menge statt
   * Häkchen fällt auf, wenn der Plan später mehr braucht.
   */
  bought: Amounts
  customItems: CustomItem[]
  /** Nach dem Abschluss rechnet die Liste mit dem Vorrat von vorher weiter. */
  completed: { date: IsoDate; stockBefore: Amounts; stockAfter: Amounts } | null
}
