/*
 * Custo de aquisição: o produtor informa o valor total ou o preço por arroba vezes as
 * arrobas negociadas. Nos dois casos quem usa o campo recebe só o total, em texto pt-BR
 * ("41.800,00"), como já era antes. A conta por arroba é feita aqui, no navegador.
 */
import { useState } from 'react'
import { Check } from 'lucide-react'
import { Field } from '@/shared/ui/UI'
import { decimalParaApi, decimalParaCampo, padraoDecimal } from '@/features/herd/model'

type Mode = 'total' | 'arroba'

const FORMAS: [Mode, string][] = [
  ['total', 'Valor total'],
  ['arroba', 'Preço por arroba'],
]

type Props = {
  label?: string
  value: string
  onChange: (total: string) => void
  /** Erro do campo de valor total (validação do formulário ou resposta da API). */
  error?: string
  /** Avisa quando a conta por arroba está incompleta ou inválida: o formulário não deve seguir. */
  onInvalidChange?: (invalid: boolean) => void
  /** Texto de apoio abaixo do campo. */
  help?: string
  placeholder?: string
}

function numero(texto: string) {
  return Number(decimalParaApi(texto))
}

export default function AcquisitionCostField({
  label = 'Custo de aquisição (opcional)',
  value,
  onChange,
  error,
  onInvalidChange,
  help,
  placeholder = '0,00',
}: Props) {
  const [mode, setMode] = useState<Mode>('total')
  const [price, setPrice] = useState('')
  const [arrobas, setArrobas] = useState('')

  const priceError =
    price && (!padraoDecimal.test(price.trim()) || numero(price) <= 0)
      ? 'Use só números, com vírgula nos centavos. Ex.: 320,00'
      : undefined
  const arrobasError =
    arrobas && (!padraoDecimal.test(arrobas.trim()) || numero(arrobas) <= 0)
      ? 'Informe as arrobas. Ex.: 450 ou 15,5'
      : undefined

  function recalcular(nextPrice: string, nextArrobas: string) {
    const vazio = !nextPrice.trim() && !nextArrobas.trim()
    const valido =
      padraoDecimal.test(nextPrice.trim()) &&
      padraoDecimal.test(nextArrobas.trim()) &&
      numero(nextPrice) > 0 &&
      numero(nextArrobas) > 0
    if (valido) {
      const total = Math.round(numero(nextPrice) * numero(nextArrobas) * 100) / 100
      onChange(decimalParaCampo(total.toFixed(2)))
    } else {
      onChange('')
    }
    // Vazio é permitido (o campo é opcional); só conta pela metade ou errada bloqueia.
    onInvalidChange?.(!vazio && !valido)
  }

  function trocar(next: Mode) {
    if (next === mode) return
    setMode(next)
    // O total já calculado continua no formulário; a conta por arroba recomeça do zero.
    setPrice('')
    setArrobas('')
    onInvalidChange?.(false)
  }

  return (
    <div className="form-stack">
      <div className="sale-mode acquisition-mode" role="radiogroup" aria-label="Como informar o custo de aquisição">
        {FORMAS.map(([key, text]) => (
          <button
            type="button"
            role="radio"
            aria-checked={mode === key}
            className={mode === key ? 'active' : ''}
            onClick={() => trocar(key)}
            key={key}
          >
            {mode === key && <Check aria-hidden="true" />}
            {text}
          </button>
        ))}
      </div>
      {mode === 'total' ? (
        <Field
          label={label}
          inputMode="decimal"
          value={value}
          placeholder={placeholder}
          onChange={(event) => onChange(event.target.value)}
          error={error}
          suffix={<span className="field-suffix">R$</span>}
        />
      ) : (
        <>
          <div className="form-grid">
            <Field
              label="Preço por arroba"
              inputMode="decimal"
              value={price}
              placeholder="0,00"
              onChange={(event) => {
                setPrice(event.target.value)
                recalcular(event.target.value, arrobas)
              }}
              error={priceError}
              suffix={<span className="field-suffix">R$/@</span>}
            />
            <Field
              label="Total de arrobas"
              inputMode="decimal"
              value={arrobas}
              placeholder="0"
              onChange={(event) => {
                setArrobas(event.target.value)
                recalcular(price, event.target.value)
              }}
              error={arrobasError}
              suffix={<span className="field-suffix">@</span>}
            />
          </div>
          <p className="live-equation acquisition-total" aria-live="polite">
            {value ? (
              <>
                {arrobas} @ × R$ {price} ={' '}
                <strong>R$ {value}</strong>
              </>
            ) : (
              'Informe o preço e as arrobas para ver o total.'
            )}
          </p>
          {error && (
            <p className="field__error" role="alert">
              {error}
            </p>
          )}
        </>
      )}
      {help && <p className="field-help">{help}</p>}
    </div>
  )
}
