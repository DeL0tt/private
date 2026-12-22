import { useState } from 'react'
import type { ById } from '../domain/demand'
import type { Ingredient, Swap } from '../domain/types'
import { t } from '../i18n'
import { Button, ErrorText, TextField } from './controls'
import { amountInput, formatAmount, parseAmount } from './format'
import { IngredientPicker } from './ItemsEditor'

/** Wählt die neue Zutat und rechnet das Mengenverhältnis aus einer Beispielmenge. */
export const SwapForm = ({
  from,
  amount,
  ingredients,
  hint,
  confirm,
  onSwap,
}: {
  from: Ingredient
  amount: number
  ingredients: ById<Ingredient>
  hint: string
  confirm: string
  onSwap: (swap: Swap) => void
}) => {
  const [to, setTo] = useState<Ingredient | null>(null)
  const [text, setText] = useState('')
  const [error, setError] = useState(false)
  if (!to) {
    return (
      <IngredientPicker
        ingredients={[...ingredients.values()]}
        exclude={[from.id]}
        onPick={(picked) => {
          setTo(picked)
          setText(picked.unit === from.unit ? amountInput(amount) : '')
        }}
      />
    )
  }
  return (
    <form
      className="space-y-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        const value = parseAmount(text)
        setError(!value)
        if (value) onSwap({ from: from.id, to: to.id, factor: value / amount })
      }}
    >
      <TextField
        label={`${t('swap.amount', { amount: formatAmount(amount, from.unit), name: from.name, to: to.name })} (${t(`unit.${to.unit}`)})`}
        inputMode="decimal"
        value={text}
        onText={setText}
      />
      {error && <ErrorText>{t('error.amount', { name: to.name })}</ErrorText>}
      <p className="text-sm text-muted">{hint}</p>
      <Button type="submit" look="primary">
        {confirm}
      </Button>
    </form>
  )
}
