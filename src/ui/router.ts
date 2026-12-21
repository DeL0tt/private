import { useSyncExternalStore } from 'react'

/** Adressen hinter dem Rautezeichen, damit die App auf jedem statischen Host läuft. */
const subscribe = (changed: () => void) => {
  window.addEventListener('hashchange', changed)
  return () => {
    window.removeEventListener('hashchange', changed)
  }
}
export const usePath = (): string[] =>
  useSyncExternalStore(subscribe, () => window.location.hash).replace(/^#\/?/, '').split('/').filter(Boolean)

export const go = (path: string) => {
  window.location.hash = path
}
