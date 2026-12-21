import { useEffect, useState } from 'react'
import { createDexieStorage } from '../data/dexieStorage'

export const storage = createDexieStorage()

export type Loaded<T> = { state: 'loading' } | { state: 'error' } | { state: 'ready'; data: T }

/** Liest Daten und bleibt aktuell. `query` muss stabil sein: außerhalb der Komponente oder per useCallback. */
export const useWatch = <T>(query: () => Promise<T>): Loaded<T> => {
  const [result, setResult] = useState<{ query: () => Promise<T>; loaded: Loaded<T> } | null>(null)
  useEffect(
    () =>
      storage.watch(
        query,
        (data) => {
          setResult({ query, loaded: { state: 'ready', data } })
        },
        () => {
          setResult({ query, loaded: { state: 'error' } })
        },
      ),
    [query],
  )
  // Ein Ergebnis der vorigen Abfrage gehört nicht zur neuen.
  return result?.query === query ? result.loaded : { state: 'loading' }
}

export const loadIngredients = async () =>
  (await storage.ingredients.list()).sort((a, b) => a.name.localeCompare(b.name, 'de'))
export const loadRecipes = async () =>
  (await storage.recipes.list()).sort((a, b) => a.name.localeCompare(b.name, 'de'))

/** Führt eine Änderung aus und merkt sich, ob sie scheiterte. */
export const useSave = () => {
  const [failed, setFailed] = useState(false)
  const save = (work: Promise<unknown>, then?: () => void) => {
    setFailed(false)
    work.then(
      () => then?.(),
      () => {
        setFailed(true)
      },
    )
  }
  return { failed, save }
}
