import de from './de.json'

export type MessageKey = keyof typeof de
export const locale = 'de-DE'

/** Setzt Werte in Texte ein: t('plan.shopping', { date: '…' }). */
export const t = (key: MessageKey, values: Record<string, string | number> = {}): string =>
  de[key].replace(/\{(\w+)\}/g, (match, name: string) => String(values[name] ?? match))
