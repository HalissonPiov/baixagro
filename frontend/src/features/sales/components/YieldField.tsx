/*
 * Rendimento de carcaça da venda: começa no padrão da propriedade (RN18) e pode ser
 * trocado por qualquer valor digitado, só para esta venda. O padrão da propriedade
 * continua o mesmo em Configurações.
 */
import { useState } from 'react'
import { Pencil, RotateCcw } from 'lucide-react'
import { Button, Field } from '@/shared/ui/UI'

type Props = {
  label?: string
  value: number
  /** Rendimento padrão da propriedade, em %. */
  defaultValue: number
  onChange: (value: number) => void
  error?: string
}

const pct = (n: number) => `${n.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`

export function YieldField({ label = 'Rendimento de carcaça', value, defaultValue, onChange, error }: Props) {
  const [editing, setEditing] = useState(false)
  const custom = value !== defaultValue
  // Valor fora do padrão (ou inválido) sempre aparece no campo, para nunca ficar escondido.
  const open = editing || custom || Boolean(error)

  if (!open) {
    return (
      <div className="field yield-field">
        <span className="field__label">{label}</span>
        <div className="yield-field__row">
          <strong>{pct(value)}</strong>
          <small>padrão da propriedade</small>
          <Button
            type="button"
            variant="ghost"
            icon={<Pencil size={16} aria-hidden="true" />}
            onClick={() => setEditing(true)}
            aria-label={`Alterar ${label.toLowerCase()}`}
          >
            Alterar
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="field yield-field">
      <Field
        label={label}
        type="number"
        inputMode="decimal"
        min="1"
        max="100"
        step="0.01"
        value={value}
        error={error}
        onChange={(e) => onChange(Number(e.target.value))}
        suffix={<span className="field-suffix">%</span>}
      />
      <div className="yield-field__row">
        <small>Padrão da propriedade: {pct(defaultValue)}</small>
        {(custom || error) && (
          <Button
            type="button"
            variant="ghost"
            icon={<RotateCcw size={16} aria-hidden="true" />}
            onClick={() => {
              onChange(defaultValue)
              setEditing(false)
            }}
          >
            Usar o padrão
          </Button>
        )}
      </div>
    </div>
  )
}
