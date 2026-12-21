import { useEffect, useState } from 'react'
import { createDexieStorage } from '../data/dexieStorage'

export const storage = createDexieStorage()

export type Loaded<T> = { state: 'loading' } | { state: 'error' } | { state: 'ready'; data: T }

/** Liest Daten und bleibt aktuell. `query` muss außerhalb der Komponente oder per useCallback stabil sein. */
export const useWatch = <T>(query: () => Promise<T>): Loaded<T> => {
  const [result, setResult] = useState<Loaded<T>>({ state: 'loading' })
  useEffect(
    () =>
      storage.watch(
        query,
        (data) => {
          setResult({ state: 'ready', data })
        },
        () => {
          setResult({ state: 'error' })
        },
      ),
    [query],
  )
  return result
}
