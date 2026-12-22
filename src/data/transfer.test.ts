import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Profile } from '../domain/types'
import { builtInChains, builtInIngredients, builtInRecipes, demo } from '../seed'
import { activePlan, addOwnPrice, completeShopping, newId, saveStore, updateList } from './actions'
import { createDexieStorage } from './dexieStorage'
import { exportAll, exportPlan, exportRecipes, type TransferFile } from './exportData'
import { applyImport, parseFile, previewImport } from './importData'
import { loadPlan } from './loadPlan'
import type { Storage } from './repository'
import { ensureStarter, seedDemo } from './seed'

const today = '2027-01-02'
const newProfile: Profile = {
  id: 'neu', name: 'Mein Haushalt', persons: 1, budget: 3500, diet: 'all', allergies: [], dislikes: [], equipment: ['stove'], homeStoreId: null,
}
const target = { chainIds: builtInChains.map((c) => c.id), newProfile }
const recipe = builtInRecipes.find((r) => r.id === 'reispfanne')
const ingredient = builtInIngredients[0]
if (!recipe || !ingredient) throw new Error('Testdaten fehlen')
const starter = { ingredients: builtInIngredients, recipes: builtInRecipes }

let mine: Storage
let other: Storage
beforeEach(async () => {
  mine = createDexieStorage(`a-${newId()}`)
  other = createDexieStorage(`b-${newId()}`)
  await ensureStarter(mine, starter)
  await ensureStarter(other, starter)
  await seedDemo(mine, demo)
})

/** Schickt die Datei durch JSON und Prüfung wie im echten Ablauf. */
const read = (file: TransferFile): TransferFile => {
  const result = parseFile(JSON.stringify(file))
  if ('problem' in result) throw new Error(result.problem)
  return result.file
}
const states = async (storage: Storage, file: TransferFile) => {
  const result = await previewImport(storage, file, target)
  if ('problem' in result) return result.problem
  const count = (state: string) => result.changes.filter((c) => c.state === state).length
  return { new: count('new'), different: count('different') }
}

describe('Sicherung', () => {
  it('stellt auf einem neuen Gerät alles wieder her', async () => {
    await saveStore(mine, { id: 'hof', chainId: 'eigene', name: '' }, { id: 'eigene', name: 'Hofladen' })
    const skyr = demo.ingredients.find((i) => i.id === 'skyr')
    if (skyr) await addOwnPrice(mine, skyr, 'demo-store', 179, new Date('2027-01-01T10:00:00Z'))
    await updateList(mine, 'demo-plan', (s) => ({
      ...s, customItems: [{ id: 'x', name: 'Seife', packs: 1, cents: null, department: 'other' }],
    }))
    await completeShopping(mine, 'demo-plan', today, true, 3500)
    const saved = await exportAll(mine, today)
    await applyImport(other, read(saved), target, false)
    expect(await exportAll(other, today)).toEqual(saved)
    expect((await activePlan(other))?.id).toBe('demo-plan')
  })
  it('meldet beim zweiten Mal nichts Neues', async () => {
    expect(await states(mine, read(await exportAll(mine, today)))).toEqual({ new: 0, different: 0 })
  })
  it('überschreibt Abweichendes nur auf Wunsch', async () => {
    const file = read(await exportAll(mine, today))
    await mine.recipes.put({ ...recipe, name: 'Meine Reispfanne' })
    await mine.stock.replace('demo-profile', new Map([['reis', 100]]))
    expect(await states(mine, file)).toEqual({ new: 0, different: 2 })
    await applyImport(mine, file, target, false)
    expect((await mine.recipes.get('reispfanne'))?.name).toBe('Meine Reispfanne')
    expect(await mine.stock.list()).toHaveLength(1)
    await applyImport(mine, file, target, true)
    expect((await mine.recipes.get('reispfanne'))?.name).toBe('Reispfanne')
    expect(await mine.stock.list()).toEqual([])
  })
})

describe('Teilen', () => {
  it('verrät nichts über den Haushalt', async () => {
    const text = JSON.stringify(await exportPlan(mine, 'demo-plan', today))
    for (const secret of ['Magerquark', 'demo-profile', 'demo-store', 'Beispielfiliale']) expect(text).not.toContain(secret)
  })
  it('bringt die Woche auf ein leeres Gerät und öffnet sie', async () => {
    await updateList(mine, 'demo-plan', (s) => ({ ...s, bought: { reis: 1000 } }))
    await applyImport(other, read(await exportPlan(mine, 'demo-plan', today)), target, false)
    const plan = await activePlan(other)
    expect(plan).toMatchObject({ id: 'demo-plan', profileId: 'neu', storeId: null })
    const view = await loadPlan(other, 'demo-plan')
    expect(view?.list.totals.total).toBe(3181)
    expect(view?.state.bought).toEqual({ reis: 1000 })
  })
  it('legt eine schon vorhandene Woche daneben', async () => {
    await applyImport(mine, read(await exportPlan(mine, 'demo-plan', today)), target, true)
    const plans = await mine.plans.list()
    expect(plans).toHaveLength(2)
    expect(await mine.plans.get('demo-plan')).toEqual(demo.plan)
    expect((await activePlan(mine))?.id).not.toBe('demo-plan')
  })
  it('nimmt eigene Rezepte samt eigenen Zutaten mit', async () => {
    const feta = { ...ingredient, id: 'feta', name: 'Feta' }
    await mine.ingredients.put(feta)
    await mine.recipes.put({ id: 'salat', name: 'Salat', portions: 1, items: [{ ingredientId: 'feta', amount: 100 }], steps: [] })
    await applyImport(other, read(await exportRecipes(mine, ['salat'], today)), target, false)
    expect(await other.ingredients.get('feta')).toEqual(feta)
    expect(await other.profiles.list()).toEqual([])
  })
  it('kann über eine gefälschte Datei keine Haushalte oder Preise ändern', async () => {
    const file = { ...(await exportAll(mine, today)), kind: 'share' as const, profiles: [{ ...demo.profile, name: 'Fremd' }], plans: [], lists: [] }
    await applyImport(mine, read(file), target, true)
    expect((await mine.profiles.get('demo-profile'))?.name).toBe('Beispielwoche')
  })
})

describe('Prüfung', () => {
  const broken = async (change: (file: TransferFile) => unknown) =>
    parseFile(JSON.stringify(change(await exportAll(mine, today))))

  it('lehnt Unlesbares und neuere Dateien ab', async () => {
    expect(parseFile('kein json')).toEqual({ problem: 'unreadable' })
    expect(parseFile('{}')).toEqual({ problem: 'unreadable' })
    expect(await broken((f) => ({ ...f, version: 2 }))).toEqual({ problem: 'newer' })
    expect(await broken((f) => ({ ...f, ingredients: [{ ...f.ingredients[0], packSize: 0 }] }))).toEqual({ problem: 'unreadable' })
    expect(await broken((f) => ({ ...f, plans: [{ ...demo.plan, end: { date: '9999-12-31', meal: 'dinner' } }] }))).toEqual({ problem: 'unreadable' })
    expect(await broken((f) => ({ ...f, plans: [{ ...demo.plan, shoppingDate: '2027-02-31' }] }))).toEqual({ problem: 'unreadable' })
  })
  it('lehnt fehlende Verweise und andere Einheiten ab, ohne etwas zu speichern', async () => {
    const file = await exportAll(mine, today)
    const missing = { ...file, recipes: [{ ...recipe, items: [{ ingredientId: 'gibtsnicht', amount: 1 }] }] }
    expect(await states(other, read(missing))).toBe('incomplete')
    await expect(applyImport(other, read(missing), target, true)).rejects.toThrow('incomplete')
    expect(await other.plans.list()).toEqual([])
    const units = { ...file, ingredients: file.ingredients.map((i) => (i.id === 'reis' ? { ...i, unit: 'piece' as const } : i)) }
    expect(await states(mine, read(units))).toBe('units')
  })
})
