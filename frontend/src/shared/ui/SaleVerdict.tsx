import type { ReactNode } from 'react'
import { ArrowDownRight, ArrowUpRight, CircleHelp, Minus } from 'lucide-react'
import { money } from '@/shared/demo/data'

export type SaleTone = 'gain' | 'loss' | 'even' | 'unknown'

/** Valor em reais com espaço inseparável: "R$" não fica sozinho no fim da linha. */
export function reais(value: number) {
  return money(value).replace(' ', ' ')
}

/**
 * Situação de venda do saldo hoje (RN28), em frase: compara a cotação de referência
 * com o ponto de equilíbrio. Só traduz números que já vêm calculados; não calcula regra.
 */
export function saleSituation({
  breakEven,
  difference,
  noun = 'lote',
}: {
  /** Ponto de equilíbrio do saldo, em R$ por arroba. null: sem peso para estimar. */
  breakEven: number | null
  /** Cotação menos o equilíbrio. null: sem cotação registrada. */
  difference: number | null
  /** "lote" ou "animal", para a frase. */
  noun?: string
}): { tone: SaleTone; headline: string; detail: string } {
  if (breakEven === null) {
    return {
      tone: 'unknown',
      headline: 'Sem peso para comparar',
      detail: 'Informe o peso para ver se a venda cobre o custo.',
    }
  }
  if (difference === null) {
    return {
      tone: 'unknown',
      headline: `Equilíbrio de ${reais(breakEven)} por arroba`,
      detail: 'Registre a cotação para comparar com o preço de hoje.',
    }
  }
  if (difference < 0) {
    return {
      tone: 'loss',
      headline: 'Vender hoje dá prejuízo',
      detail: `O ${noun} precisa de ${reais(breakEven)} por arroba; a cotação está ${reais(Math.abs(difference))} abaixo.`,
    }
  }
  if (difference === 0) {
    return {
      tone: 'even',
      headline: 'Vender hoje empata',
      detail: `A cotação é igual ao equilíbrio de ${reais(breakEven)} por arroba.`,
    }
  }
  return {
    tone: 'gain',
    headline: 'Vender hoje cobre o custo',
    detail: `Sobram ${reais(difference)} por arroba acima do equilíbrio de ${reais(breakEven)}.`,
  }
}

const icons = { gain: ArrowUpRight, loss: ArrowDownRight, even: Minus, unknown: CircleHelp }

/** Frase de situação de venda com cor, ícone e texto: a cor nunca fala sozinha. */
export function SaleVerdict({
  breakEven,
  difference,
  noun,
  size = 'md',
  action,
}: {
  breakEven: number | null
  difference: number | null
  noun?: string
  size?: 'md' | 'lg'
  /** Botão de ajuda ou outra ação ao lado da frase. */
  action?: ReactNode
}) {
  const { tone, headline, detail } = saleSituation({ breakEven, difference, noun })
  const Icon = icons[tone]
  return (
    <span className={`lot-verdict lot-verdict--${tone} ${size === 'lg' ? 'lot-verdict--lg' : ''}`}>
      <Icon aria-hidden="true" />
      <span>
        <strong>{headline}</strong>
        <small>{detail}</small>
      </span>
      {action}
    </span>
  )
}
