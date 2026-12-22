import { useId, useState } from 'react'
import type { TransferFile } from '../../data/exportData'
import { applyImport, KINDS, MAX_FILE_BYTES, parseFile, previewImport, type ImportPreview, type ImportProblem } from '../../data/importData'
import { t, tn } from '../../i18n'
import { builtInChains } from '../../seed'
import { Button, buttonClass, ErrorText } from '../../ui/controls'
import { formatDate } from '../../ui/format'
import { storage, useSave } from '../../ui/storage'
import { newHousehold } from '../settings/household'

type State =
  | { step: 'choose'; problem?: ImportProblem | 'tooBig' }
  | { step: 'check'; file: TransferFile; preview: ImportPreview }
  | { step: 'done' }

const newTarget = () => ({ chainIds: builtInChains.map((c) => c.id), newProfile: newHousehold(0) })

/** Liest eine Datei, zeigt erst den Unterschied und schreibt nur nach Bestätigung. */
export const ImportPage = () => {
  const [state, setState] = useState<State>({ step: 'choose' })
  const [target] = useState(newTarget)
  const [replace, setReplace] = useState(false)
  const [busy, setBusy] = useState(false)
  const inputId = useId()
  const { failed, save } = useSave()

  const read = async (blob: File) => {
    if (blob.size > MAX_FILE_BYTES) {
      setState({ step: 'choose', problem: 'tooBig' })
      return
    }
    const parsed = parseFile(await blob.text())
    if ('problem' in parsed) {
      setState({ step: 'choose', problem: parsed.problem })
      return
    }
    const preview = await previewImport(storage, parsed.file, target)
    setReplace(false)
    setState(
      'problem' in preview
        ? { step: 'choose', problem: preview.problem }
        : { step: 'check', file: parsed.file, preview },
    )
  }

  return (
    <div className="max-w-xl">
      <a href="#/settings" className={`${buttonClass('quiet')} -ml-2`}>
        {t('settings.title')}
      </a>
      <h1 className="text-3xl font-bold">{t('import.title')}</h1>
      {failed && <ErrorText>{t('import.failed')}</ErrorText>}

      {state.step === 'done' && (
        <div role="status" className="mt-4">
          <p className="text-lg">{t('import.done')}</p>
          <a href="#/plan" className={`${buttonClass('primary')} mt-4`}>
            {t('stock.toPlan')}
          </a>
        </div>
      )}

      {state.step === 'choose' && (
        <>
          <p className="mt-2 text-muted">{t('import.text')}</p>
          {state.problem && (
            <div className="mt-4">
              <ErrorText>{t(`import.problem.${state.problem}`)}</ErrorText>
            </div>
          )}
          <label htmlFor={inputId} className="mt-5 mb-1 block font-medium">
            {t('import.file')}
          </label>
          <input
            id={inputId}
            type="file"
            accept=".json,application/json"
            className="block w-full file:mr-4 file:min-h-11 file:rounded-lg file:border-0 file:bg-rim file:px-5 file:font-semibold file:text-on-rim"
            onChange={(e) => {
              const blob = e.target.files?.[0]
              // Dieselbe Datei soll sich nach einem Fehler erneut wählen lassen.
              e.target.value = ''
              if (blob) save(read(blob))
            }}
          />
        </>
      )}

      {state.step === 'check' && (
        <Check
          file={state.file}
          preview={state.preview}
          replace={replace}
          busy={busy}
          onReplace={setReplace}
          onCancel={() => {
            setState({ step: 'choose' })
          }}
          onConfirm={() => {
            setBusy(true)
            save(
              applyImport(storage, state.file, target, replace).finally(() => {
                setBusy(false)
              }),
              () => {
                setState({ step: 'done' })
              },
            )
          }}
        />
      )}
    </div>
  )
}

const summary = (changes: ImportPreview['changes']): string =>
  KINDS.flatMap((kind) => {
    const count = changes.filter((c) => c.kind === kind).length
    return count > 0 ? [tn(`import.kind.${kind}`, count)] : []
  }).join(', ')

const MAX_NAMES = 12

const Check = ({
  file,
  preview,
  replace,
  busy,
  onReplace,
  onCancel,
  onConfirm,
}: {
  file: TransferFile
  preview: ImportPreview
  replace: boolean
  busy: boolean
  onReplace: (replace: boolean) => void
  onCancel: () => void
  onConfirm: () => void
}) => {
  const group = useId()
  const by = (state: string) => preview.changes.filter((c) => c.state === state)
  const [fresh, same, different] = [by('new'), by('same'), by('different')]
  const names = different.filter((c) => c.kind !== 'receipt').map((c) => c.name)
  const nothing = fresh.length + different.length === 0
  return (
    <>
      <p className="mt-2 text-muted">
        {t(file.kind === 'backup' ? 'import.backupFrom' : 'import.sharedFrom', { date: formatDate(file.exportedAt) })}
      </p>
      {nothing && <p className="mt-4 text-lg">{t('import.nothing')}</p>}
      {fresh.length > 0 && (
        <section className="mt-5">
          <h2 className="text-lg font-bold">{t('import.new')}</h2>
          <p>{summary(fresh)}</p>
          {file.kind === 'share' && file.plans.length > 0 && <p className="text-muted">{t('import.sharedWeek')}</p>}
        </section>
      )}
      {!nothing && same.length > 0 && (
        <section className="mt-5">
          <h2 className="text-lg font-bold">{t('import.same')}</h2>
          <p>{summary(same)}</p>
        </section>
      )}
      {different.length > 0 && (
        <section className="mt-5">
          <h2 className="text-lg font-bold">{t('import.different')}</h2>
          <p>{summary(different)}</p>
          <p className="text-muted">
            {names.slice(0, MAX_NAMES).join(', ')}
            {names.length > MAX_NAMES && ` ${t('import.more', { count: names.length - MAX_NAMES })}`}
          </p>
          <fieldset className="mt-3">
            <legend className="font-medium">{t('import.choice')}</legend>
            {[false, true].map((value) => (
              <label key={String(value)} className="flex min-h-11 items-center gap-3">
                <input
                  type="radio"
                  name={group}
                  className="size-5 accent-rim"
                  checked={replace === value}
                  onChange={() => {
                    onReplace(value)
                  }}
                />
                {t(value ? 'import.replace' : 'import.keep')}
              </label>
            ))}
          </fieldset>
        </section>
      )}
      <div className="mt-6 flex gap-3">
        {!nothing && (
          <Button look="primary" disabled={busy || (fresh.length === 0 && !replace)} onClick={onConfirm}>
            {t('import.confirm')}
          </Button>
        )}
        <Button onClick={onCancel}>{t(nothing ? 'action.back' : 'action.cancel')}</Button>
      </div>
    </>
  )
}
