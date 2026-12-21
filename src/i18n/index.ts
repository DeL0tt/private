import de from './de.json'

export type MessageKey = keyof typeof de
type PluralKey = MessageKey extends infer K ? (K extends `${infer Base}.other` ? Base : never) : never
export const locale = 'de-DE'

/** Setzt Werte in Texte ein: t('plan.shopping', { date: '…' }). */
export const t = (key: MessageKey, values: Record<string, string | number> = {}): string =>
  de[key].replace(/\{(\w+)\}/g, (match, name: string) => String(values[name] ?? match))

/** Wählt zwischen Einzahl und Mehrzahl: tn('portions', 3). */
export const tn = (key: PluralKey, count: number): string =>
  t(`${key}.${count === 1 ? 'one' : 'other'}` as MessageKey, { count })
