/*
 * Separar um animal do lote: ele vira um registro individual, com a sua parte do custo do
 * lote. Serve para o animal doente ou que passou a ter gastos só dele. Não se desfaz.
 */
import { useState } from 'react'
import { Split } from 'lucide-react'
import { ApiError } from '@/shared/api/client'
import { Button, Field, Modal } from '@/shared/ui/UI'
import { individualizarAnimal, type RegistroDetalhe } from '@/features/herd/api'
import { hojeIso } from '@/features/herd/model'

type Props = {
  open: boolean
  onClose: () => void
  propertyId: string
  recordSlug: string
  animalId: number
  /** Nome sugerido para o novo registro (nome ou brinco do animal). */
  suggestedName: string
  /** Roda antes de separar, por exemplo para salvar os dados editados do animal. */
  beforeSeparate?: () => Promise<void>
  onSeparated: (registro: RegistroDetalhe) => void
}

export default function SeparateAnimalModal({
  open,
  onClose,
  propertyId,
  recordSlug,
  animalId,
  suggestedName,
  beforeSeparate,
  onSeparated,
}: Props) {
  const today = hojeIso()
  const [name, setName] = useState(suggestedName)
  const [date, setDate] = useState(today)
  const [saving, setSaving] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [serverError, setServerError] = useState<{ campo: string | null; message: string } | null>(null)

  const nameError =
    serverError?.campo === 'identificacao'
      ? serverError.message
      : submitted && !name.trim()
        ? 'Informe um nome para o animal.'
        : undefined
  const dateError =
    serverError?.campo === 'data_separacao'
      ? serverError.message
      : date > today
        ? 'A data da separação não pode ser futura.'
        : submitted && !date
          ? 'Informe a data.'
          : undefined
  const generalError =
    serverError && !['identificacao', 'data_separacao'].includes(serverError.campo ?? '')
      ? serverError.message
      : undefined

  return (
    <Modal open={open} onClose={onClose} title="Separar do lote">
      <form
        className="form-stack"
        noValidate
        onSubmit={async (event) => {
          event.preventDefault()
          setSubmitted(true)
          if (!name.trim() || !date || date > today) return
          setSaving(true)
          setServerError(null)
          try {
            await beforeSeparate?.()
            onSeparated(
              await individualizarAnimal(propertyId, recordSlug, animalId, {
                identificacao: name.trim(),
                data_separacao: date,
              }),
            )
          } catch (erro) {
            setServerError({
              campo: erro instanceof ApiError ? (erro.campo ?? null) : null,
              message:
                erro instanceof ApiError && [404, 409, 422].includes(erro.status)
                  ? erro.message
                  : erro instanceof Error && !(erro instanceof ApiError)
                    ? erro.message
                    : 'Não foi possível separar agora. Tente de novo em instantes.',
            })
          } finally {
            setSaving(false)
          }
        }}
      >
        <p className="modal-copy">
          O animal sai do lote e vira um registro individual, com os gastos e a venda só dele. Ele leva a
          parte dele do custo do lote (o custo médio por cabeça daquele dia). Não dá para desfazer.
        </p>
        <Field
          label="Nome do registro individual"
          value={name}
          maxLength={80}
          onChange={(event) => setName(event.target.value)}
          error={nameError}
        />
        <Field
          label="Data da separação"
          type="date"
          max={today}
          value={date}
          onChange={(event) => setDate(event.target.value)}
          error={dateError}
        />
        {generalError && (
          <p className="field__error" role="alert">
            {generalError}
          </p>
        )}
        <div className="modal__actions">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" icon={<Split aria-hidden="true" />} disabled={saving}>
            {saving ? 'Separando…' : 'Separar do lote'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
