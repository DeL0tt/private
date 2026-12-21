import { useEffect, useId, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react'
import { t } from '../i18n'
import type { Loaded } from './storage'

const LOOKS = {
  primary: 'bg-rim px-5 font-semibold text-on-rim',
  plain: 'border border-field px-4 font-medium',
  quiet: 'px-2 font-medium text-rim underline underline-offset-4',
  warn: 'px-2 font-medium text-warn underline underline-offset-4',
}

export const buttonClass = (look: keyof typeof LOOKS) =>
  `inline-flex min-h-11 items-center justify-center rounded-lg disabled:opacity-50 ${LOOKS[look]}`

export const Button = ({
  look = 'plain',
  className = '',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { look?: keyof typeof LOOKS }) => (
  <button type="button" {...rest} className={`${buttonClass(look)} ${className}`} />
)

export const fieldClass = 'min-h-11 w-full rounded-lg border border-field bg-raised px-3'

export const TextField = ({
  label,
  hint,
  onText,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange'> & {
  label: string
  hint?: string
  onText: (text: string) => void
}) => {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="mb-1 block font-medium">
        {label}
      </label>
      <input
        id={id}
        aria-describedby={hint ? `${id}-hint` : undefined}
        {...rest}
        className={fieldClass}
        onChange={(e) => {
          onText(e.target.value)
        }}
      />
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-sm text-muted">
          {hint}
        </p>
      )}
    </div>
  )
}

export const SelectField = <T extends string>({
  label,
  value,
  options,
  onValue,
  disabled,
  hideLabel,
}: {
  label: string
  value: T
  options: readonly { value: T; label: string }[]
  onValue: (value: T) => void
  disabled?: boolean
  hideLabel?: boolean
}) => {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className={hideLabel ? 'sr-only' : 'mb-1 block font-medium'}>
        {label}
      </label>
      <select
        id={id}
        value={value}
        disabled={disabled}
        className={`${fieldClass} disabled:opacity-60`}
        onChange={(e) => {
          const next = options.find((o) => o.value === e.target.value)
          if (next) onValue(next.value)
        }}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  )
}

export const Check = ({
  checked,
  onChecked,
  children,
}: {
  checked: boolean
  onChecked: (checked: boolean) => void
  children: ReactNode
}) => (
  <label className="flex min-h-11 items-center gap-3 py-1">
    <input
      type="checkbox"
      className="size-5 shrink-0 accent-rim"
      checked={checked}
      onChange={(e) => {
        onChecked(e.target.checked)
      }}
    />
    <span>{children}</span>
  </label>
)

export const CheckGroup = <T extends string>({
  label,
  hint,
  options,
  values,
  onValues,
}: {
  label: string
  hint?: string
  options: readonly { value: T; label: string }[]
  values: readonly T[]
  onValues: (values: T[]) => void
}) => (
  <fieldset>
    <legend className="font-medium">{label}</legend>
    {hint && <p className="text-sm text-muted">{hint}</p>}
    <div className="grid grid-cols-2 gap-x-4">
      {options.map((o) => (
        <Check
          key={o.value}
          checked={values.includes(o.value)}
          onChecked={(on) => {
            onValues(options.map((x) => x.value).filter((v) => (v === o.value ? on : values.includes(v))))
          }}
        >
          {o.label}
        </Check>
      ))}
    </div>
  </fieldset>
)

export const Stepper = ({
  label,
  value,
  min = 1,
  onValue,
}: {
  label: string
  value: number
  min?: number
  onValue: (value: number) => void
}) => (
  <div className="flex items-center justify-between gap-4 py-1">
    <span>{label}</span>
    <span className="flex items-center">
      <Button
        aria-label={t('action.less', { label })}
        disabled={value <= min}
        className="w-11 px-0! text-xl"
        onClick={() => {
          onValue(value - 1)
        }}
      >
        −
      </Button>
      <output aria-live="polite" className="w-12 text-center text-lg font-semibold tabular-nums">
        {value}
      </output>
      <Button
        aria-label={t('action.more', { label })}
        disabled={value >= 99}
        className="w-11 px-0! text-xl"
        onClick={() => {
          onValue(value + 1)
        }}
      >
        +
      </Button>
    </span>
  </div>
)

/** Am Handy am unteren Rand, am Desktop mittig. Esc schließt, der Fokus kehrt zurück. */
export const Dialog = ({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) => {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const before = document.activeElement
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
    return () => {
      // React entfernt das Element, ohne es zu schließen. Dann gäbe der Browser den Fokus nicht zurück.
      dialog?.close()
      if (before instanceof HTMLElement && before.isConnected && before !== document.body) {
        before.focus({ preventScroll: true })
      } else document.querySelector('main')?.focus({ preventScroll: true })
    }
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      className="m-0 mt-auto max-h-[88dvh] w-full max-w-none flex-col overflow-hidden rounded-t-2xl bg-paper text-ink backdrop:bg-black/50 open:flex sm:m-auto sm:max-w-lg sm:rounded-2xl"
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
    >
      <div className="flex items-start justify-between gap-4 px-5 pt-4 pb-2">
        <h2 id={titleId} className="pt-2 text-xl font-bold">
          {title}
        </h2>
        <Button look="quiet" onClick={onClose}>
          {t('action.close')}
        </Button>
      </div>
      <div className="overflow-y-auto px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]">{children}</div>
    </dialog>
  )
}

export const ErrorText = ({ children }: { children: ReactNode }) => (
  <p role="alert" className="font-medium text-warn">
    {children}
  </p>
)

/** Für Adressen, deren Eintrag gelöscht wurde. */
export const NotFound = ({ back, label }: { back: string; label: string }) => (
  <>
    <h1 className="text-2xl font-bold">{t('app.notFound')}</h1>
    <a href={`#${back}`} className={`${buttonClass('plain')} mt-4`}>
      {label}
    </a>
  </>
)

/** Zeigt Lade- und Fehlerzustand einheitlich. */
export const Ready = <T,>({ of, children }: { of: Loaded<T>; children: (data: T) => ReactNode }) => {
  if (of.state === 'loading') return <p role="status" className="py-8 text-muted">{t('app.loading')}</p>
  if (of.state === 'error') return <ErrorText>{t('app.error')}</ErrorText>
  return children(of.data)
}
