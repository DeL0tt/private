import { z } from 'zod'
import { checkPeriod } from '../domain/planEdit'
import { ALLERGENS, DEPARTMENTS, DIETS, EQUIPMENT, MEALS, ORIGINS } from '../domain/types'
import { FILE_VERSION, type TransferFile } from './exportData'

const id = z.string().min(1).max(100)
const name = z.string().min(1).max(200)
const cents = z.int().min(0).max(10_000_000)
const amount = z.number().positive().max(1_000_000)
const portions = z.int().min(1).max(999)
const isRealDate = (text: string) => {
  const ms = Date.parse(`${text}T00:00:00Z`)
  return !Number.isNaN(ms) && new Date(ms).toISOString().startsWith(text)
}
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isRealDate)
const meal = z.enum(MEALS)
const slotRef = z.object({ date, meal })
const slotKey = z.templateLiteral([z.string().regex(/^\d{4}-\d{2}-\d{2}$/), ':', meal])
const amounts = z.record(z.string(), amount)

const item = z.object({ ingredientId: id, amount: amount.nullable() })
const swap = z.object({ from: id, to: id, factor: z.number().positive().max(1000) })

const plan = z
  .object({
    id,
    profileId: id,
    name,
    start: slotRef,
    end: slotRef,
    meals: z.array(meal),
    shoppingDate: date,
    budget: cents,
    storeId: id.nullable(),
    batches: z.array(z.object({ id, recipeId: id, cookedAt: slotRef, portions, swaps: z.array(swap) })),
    slots: z.record(
      slotKey,
      z.discriminatedUnion('kind', [
        z.object({ kind: z.literal('batch'), batchId: id, portions }),
        z.object({ kind: z.literal('simple'), name, items: z.array(item) }),
        z.object({ kind: z.literal('out') }),
      ]),
    ),
    snacks: z.array(item),
    isTemplate: z.boolean(),
  })
  .refine((p) => checkPeriod(p) === null)

const customItem = z.object({ id, name, packs: portions, cents: cents.nullable(), department: z.enum(DEPARTMENTS) })

const list = z.object({
  planId: id,
  bought: amounts,
  customItems: z.array(customItem),
  completed: z.object({ date, stockBefore: amounts, stockAfter: amounts }).nullable(),
})

const profile = z.object({
  id,
  name,
  persons: z.int().min(1).max(99),
  budget: cents,
  diet: z.enum(DIETS),
  allergies: z.array(z.enum(ALLERGENS)),
  dislikes: z.array(name),
  equipment: z.array(z.enum(EQUIPMENT)),
  homeStoreId: id.nullable(),
})

const recipe = z.object({
  id,
  name,
  portions,
  items: z.array(item),
  steps: z.array(z.string().max(5000)),
  needs: z.array(z.enum(EQUIPMENT)).optional(),
})

const ingredient = z.object({
  id,
  name,
  unit: z.enum(['g', 'ml', 'piece']),
  packSize: amount,
  packLabel: name.optional(),
  department: z.enum(DEPARTMENTS),
  storable: z.boolean(),
  alwaysAvailable: z.boolean(),
  estimatedPrice: cents.nullable(),
  origin: z.enum(ORIGINS),
  allergens: z.array(z.enum(ALLERGENS)).nullable(),
})

const price = z.object({
  id, ingredientId: id, storeId: id, cents, packSize: amount, date, createdAt: z.string().max(40),
})
const receipt = z.object({
  planId: id, storeId: id, date, total: cents, estimated: cents, known: cents, unpriced: z.int().min(0),
})

/** Unbekannte Felder fallen weg, alles andere muss genau passen. */
export const transferSchema: z.ZodType<TransferFile> = z.object({
  app: z.literal('wochenplaner'),
  version: z.literal(FILE_VERSION),
  kind: z.enum(['backup', 'share']),
  exportedAt: date,
  activePlan: id.nullable(),
  profiles: z.array(profile),
  plans: z.array(plan),
  lists: z.array(list),
  stock: z.array(z.object({ profileId: id, ingredientId: id, amount })),
  recipes: z.array(recipe),
  ingredients: z.array(ingredient),
  chains: z.array(z.object({ id, name })),
  stores: z.array(z.object({ id, chainId: id, name: z.string().max(200) })),
  prices: z.array(price),
  receipts: z.array(receipt),
})

/** Erkennt Dateien, die eine neuere App geschrieben hat. */
export const isNewer = (json: unknown): boolean =>
  z.object({ app: z.literal('wochenplaner'), version: z.number().gt(FILE_VERSION) }).safeParse(json).success
