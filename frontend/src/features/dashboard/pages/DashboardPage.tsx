/*
 * Resumo da propriedade (pacote 9, RF30): totais vindos de GET /summary, registros do
 * Rebanho e cotação de referência (pacote 8).
 *
 * Ordem da tela (refatoração de UX, 12/2026): o que fazer hoje, os números da fazenda e a
 * situação de cada lote; os gastos previstos e o custo por categoria vêm depois.
 *
 * Vencimentos e "Marcar como pago" (A2), "A confirmar" e gastos previstos (A6) vêm do resumo.
 * "Simular venda" (A10) aparece só com o recurso ligado. A evolução do custo mensal não tem requisito.
 * Parâmetro de URL: ?nova=<n> mostra o aviso de propriedade recém-cadastrada.
 */
import { CowIcon } from '@/features/herd/components/CattleIcons'
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Beef,
  CalendarClock,
  Camera,
  ChevronRight,
  CircleCheck,
  CircleHelp,
  ClipboardCheck,
  Minus,
  Package,
  Scale,
  Syringe,
  TrendingUp,
  WalletCards,
  Wheat,
} from 'lucide-react'
import AppShell from '@/shared/layout/AppShell'
import { Button, Modal, StateView, Toast } from '@/shared/ui/UI'
import {
  QUOTE_STALE_DAYS,
  isQuoteStale,
  money,
  round2,
  type LivestockRecord,
  type RecordStatus,
} from '@/shared/demo/data'
import type { ResumoApi, StatusRegistro, VencimentoApi } from '@/shared/api/contracts'
import { recursoLigado } from '@/shared/config/recursos'
import { propertyNotFoundCopy, useActiveProperty } from '@/shared/routing/navigation'
import { CalculationContent, type QuoteInfo } from '@/shared/ui/BusinessRules'
import { useSessao } from '@/features/auth/session'
import { obterResumo } from '@/features/dashboard/api'
import { nomeDoMes, primeiroNome, saudacao } from '@/features/dashboard/model'
import { listarRegistros, type Registro } from '@/features/herd/api'
import { hojeIso, isoParaBr, paraLivestockRecord } from '@/features/herd/model'
import { alterarPagamento } from '@/features/costs/api'
import { ApiError } from '@/shared/api/client'
import { useCotacaoDeReferencia } from '@/features/market/model'
import { AggregateMarginNote } from '@/features/sales/pages/SalesPage'

const statusOrder: RecordStatus[] = [
  'Em produção',
  'Pronto para venda',
  'Parcialmente vendido',
  'Vendido',
  'Encerrado',
]

/** Ícone pelas categorias sugeridas (RF11); as criadas pelo produtor usam o padrão. */
const categoryIcons: Record<string, typeof Wheat> = {
  Alimentação: Wheat,
  Suplementos: Package,
  Sanidade: Syringe,
}

/** Status da tela → status da API. */
const statusDaApi: Record<RecordStatus, StatusRegistro> = {
  'Em produção': 'em_producao',
  'Pronto para venda': 'pronto_para_venda',
  'Parcialmente vendido': 'parcialmente_vendido',
  Vendido: 'vendido',
  Encerrado: 'encerrado',
}

/** Valor em reais que não quebra entre o "R$" e o número. */
function reais(value: number) {
  return money(value).replace(' ', '\u00a0')
}

function plural(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`
}

/** "Lote A", "Lote A e Lote B", "Lote A, Lote B e Lote C". */
function listaDeNomes(nomes: string[]) {
  if (nomes.length <= 1) return nomes.join('')
  return `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}`
}

/**
 * O miolo da rosca cresce com o texto do total (o anel mantém 30 px): o valor nunca encosta na borda.
 * Largura estimada do número a 21 px (≈ 9,2 px por caractere); o miolo precisa caber o texto mais a
 * linha "Total" acima dele, por isso entra a corda do círculo a ±20 px do centro.
 */
function donutSize(text: string) {
  const largura = text.length * 9.2 + 20
  const miolo = Math.min(200, Math.max(112, Math.ceil(Math.hypot(largura, 40))))
  return { '--donut-inner': `${miolo}px`, '--donut-size': `${miolo + 60}px` } as CSSProperties
}

const donutColors = ['var(--green-dark)', 'var(--green)', 'var(--sand)', '#bec9b9']

export default function DashboardPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { base, property, id, found } = useActiveProperty()
  const { usuario } = useSessao()
  const [helpOpen, setHelpOpen] = useState(false)
  const [paying, setPaying] = useState<number | null>(null)
  // ?nova=<n>: chegou do cadastro de propriedade, que criou n categorias sugeridas (RF11).
  const createdCategories = Number(params.get('nova'))
  const [toast, setToast] = useState<{ texto: string; erro?: boolean } | null>(
    createdCategories > 0
      ? {
          texto: `Propriedade cadastrada. Criamos ${createdCategories} ${
            createdCategories === 1 ? 'categoria' : 'categorias'
          } de custo para você começar.`,
        }
      : null,
  )
  const [load, setLoad] = useState<'loading' | 'error' | 'ready'>('loading')
  const [attempt, setAttempt] = useState(0)
  const [resumo, setResumo] = useState<ResumoApi | null>(null)
  const [registros, setRegistros] = useState<Registro[]>([])
  const { referencia } = useCotacaoDeReferencia(id)
  const quote = referencia?.cotacao ?? null

  useEffect(() => {
    if (!found) return
    let active = true
    setLoad('loading')
    Promise.all([obterResumo(id), listarRegistros(id)])
      .then(([dados, lista]) => {
        if (!active) return
        setResumo(dados)
        setRegistros(lista)
        setLoad('ready')
      })
      .catch(() => active && setLoad('error'))
    return () => {
      active = false
    }
  }, [id, found, attempt])

  if (!found) {
    return (
      <AppShell>
        <StateView
          type="empty"
          title={propertyNotFoundCopy.title}
          text={propertyNotFoundCopy.text}
          actionLabel={propertyNotFoundCopy.actionLabel}
          onAction={() => navigate(propertyNotFoundCopy.to)}
        />
      </AppShell>
    )
  }

  // Registros ativos, como no Rebanho; os inativos não entram no Resumo.
  const records = registros.filter((registro) => registro.ativo).map((registro) => paraLivestockRecord(registro, id))
  const withBalance = records.filter((record) => record.balance > 0)
  const lotsStillSelling = records.filter((record) => record.hasSale && record.balance > 0)
  const visibleState = load === 'ready' ? (records.length ? null : 'empty') : load
  const agora = new Date()
  const todayLabel = agora.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
  const nome = primeiroNome(usuario?.nome)

  // Custo por categoria (sem a aquisição) dos registros com animais, vindo da API (RF18).
  const sortedCategories: [string, number][] = (resumo?.custos_por_categoria ?? []).map((linha) => [
    linha.categoria,
    Number(linha.valor),
  ])
  const confirmedTotal = round2(sortedCategories.reduce((total, [, value]) => total + value, 0))
  const donutRows: [string, number][] = [
    ...sortedCategories.slice(0, 3),
    ...(sortedCategories.length > 3
      ? [['Outras', sortedCategories.slice(3).reduce((t, [, v]) => t + v, 0)] as [string, number]]
      : []),
  ]
  let cursor = 0
  const donutGradient = confirmedTotal
    ? `conic-gradient(${donutRows
        .map(([, value], index) => {
          const from = cursor
          cursor += (value / confirmedTotal) * 100
          return `${donutColors[index]} ${from.toFixed(2)}% ${cursor.toFixed(2)}%`
        })
        .join(', ')})`
    : undefined

  const monthTotal = Number(resumo?.custos_do_mes.total ?? 0)
  const monthCount = resumo?.custos_do_mes.quantidade ?? 0
  const monthName = resumo ? nomeDoMes(resumo.custos_do_mes.inicio) : ''
  const netMargin = resumo?.margem_liquida == null ? null : Number(resumo.margem_liquida)

  // RF15 (A2): marca como pago com a data de hoje e recarrega o Resumo.
  async function pagar(custoId: number) {
    setPaying(custoId)
    try {
      await alterarPagamento(id, custoId, { situacao: 'pago', data_pagamento: hojeIso() })
      setToast({ texto: 'Conta marcada como paga. O custo acumulado não mudou.' })
      setAttempt((atual) => atual + 1)
    } catch (erro) {
      setToast({
        texto: erro instanceof ApiError ? erro.message : 'Não foi possível registrar o pagamento. Tente de novo.',
        erro: true,
      })
    } finally {
      setPaying(null)
    }
  }

  // RF14 (A6): previstos que chegaram à data e os dos próximos 30 dias, da API.
  const previstos = resumo?.previstos ?? []
  const toConfirm = recursoLigado('custosPrevistos') ? previstos.filter((item) => item.a_confirmar).length : 0
  const upcoming = previstos.filter((item) => !item.a_confirmar)
  const upcomingTotal = round2(upcoming.reduce((total, item) => total + Number(item.valor), 0))
  // RF27 e RN28: lotes com saldo cuja cotação de referência fica abaixo do equilíbrio.
  const lotsAtLoss = quote
    ? withBalance.filter((record) => record.quoteDifference !== null && record.quoteDifference < 0)
    : []
  const quoteStale = quote ? (quote.stale ?? isQuoteStale(quote.age)) : false

  return (
    <AppShell>
      {visibleState ? (
        <>
          {/* T9: a página continua com um título principal quando só mostra o estado. */}
          <h1 className="sr-only">Resumo da {property.name}</h1>
          <StateView
            type={visibleState}
            title={
              visibleState === 'empty'
                ? 'Ainda não há lotes nesta propriedade'
                : visibleState === 'loading'
                  ? 'Montando o resumo'
                  : undefined
            }
            text={
              visibleState === 'empty'
                ? 'Cadastre o primeiro lote para ver cabeças, custos e margens no Resumo.'
                : undefined
            }
            actionLabel={visibleState === 'empty' ? 'Cadastrar lote' : undefined}
            onAction={() =>
              visibleState === 'empty'
                ? navigate(`${base}/rebanho/novo`)
                : setAttempt((atual) => atual + 1)
            }
          />
        </>
      ) : resumo ? (
        <div className="resumo">
          <header className="resumo-head">
            <div className="resumo-head__title">
              <p className="resumo-head__date">{todayLabel.charAt(0).toUpperCase() + todayLabel.slice(1)}</p>
              <h1>
                {saudacao(agora)}
                {nome ? `, ${nome}` : ''}.
              </h1>
              <p className="resumo-head__lead">Veja como está a {property.name} hoje.</p>
            </div>
            {referencia && (
              <QuoteNow quote={quote} market={referencia.praca} stale={quoteStale} base={base} />
            )}
          </header>

          <nav className="resumo-shortcuts" aria-label="Atalhos do dia a dia">
            <Link className="button button--primary" to={`${base}/custos/nova-compra`}>
              <Camera aria-hidden="true" />
              Registrar compra
            </Link>
            <Link className="button button--secondary" to={`${base}/rebanho/novo`}>
              <CowIcon aria-hidden="true" />
              Cadastrar animal ou lote
            </Link>
            {recursoLigado('simuladorDeVenda') && (
              <Link className="button button--secondary" to={`${base}/vendas?aba=simulador`}>
                <TrendingUp aria-hidden="true" />
                Simular venda
              </Link>
            )}
          </nav>

          <section className="resumo-today" aria-labelledby="resumo-hoje">
            <div className="resumo-section-head">
              <div>
                <h2 id="resumo-hoje">Hoje na fazenda</h2>
                <p>
                  Contas que vencem em até {plural(resumo.dias_de_aviso, 'dia', 'dias')}, gastos para confirmar
                  e lotes que pedem atenção.
                </p>
              </div>
              <Link className="text-link" to={`${base}/custos?aba=pagar`}>
                Ver contas a pagar
              </Link>
            </div>
            <ul className="todo-list">
              {/* Ordem: contas vencidas, prejuízo na venda, gastos a confirmar, cotação e contas a vencer. */}
              {resumo.vencimentos.filter((conta) => conta.dias_para_vencer < 0).map((conta) => (
                <BillItem
                  key={conta.custo_id}
                  conta={conta}
                  saving={paying === conta.custo_id}
                  onPay={() => void pagar(conta.custo_id)}
                />
              ))}
              {lotsAtLoss.length > 0 && (
                <TodoItem
                  tone="loss"
                  icon={<ArrowDownRight aria-hidden="true" />}
                  title={
                    lotsAtLoss.length === 1
                      ? 'Vender hoje dá prejuízo em 1 lote'
                      : `Vender hoje dá prejuízo em ${lotsAtLoss.length} lotes`
                  }
                  text={`${listaDeNomes(lotsAtLoss.map((record) => record.name))}: a cotação está abaixo do que o lote custou por arroba.`}
                  action={
                    <a className="button button--secondary" href="#seus-lotes">
                      Ver os lotes
                    </a>
                  }
                />
              )}
              {toConfirm > 0 && (
                <TodoItem
                  tone="attention"
                  icon={<ClipboardCheck aria-hidden="true" />}
                  title={
                    toConfirm === 1
                      ? 'Tem gasto previsto esperando você'
                      : `Tem ${toConfirm} gastos previstos esperando você`
                  }
                  text="Confira se aconteceu e informe o valor final. Só depois ele entra no custo."
                  action={
                    <Link className="button button--secondary" to={`${base}/custos?aba=confirmar`}>
                      Revisar gastos previstos
                    </Link>
                  }
                />
              )}
              {referencia && (quote === null || quoteStale) && (
                <TodoItem
                  tone="attention"
                  icon={<TrendingUp aria-hidden="true" />}
                  title={quote === null ? 'Registre a cotação da arroba' : 'Atualize a cotação da arroba'}
                  text={
                    quote === null
                      ? 'Sem ela, não dá para saber se vender hoje cobre o custo dos lotes.'
                      : `A última tem mais de ${QUOTE_STALE_DAYS} dias. Os comparativos com os lotes podem estar errados.`
                  }
                  action={
                    <Link className="button button--secondary" to={`${base}/mercado?acao=registrar`}>
                      Registrar cotação
                    </Link>
                  }
                />
              )}
              {resumo.vencimentos.filter((conta) => conta.dias_para_vencer >= 0).map((conta) => (
                <BillItem
                  key={conta.custo_id}
                  conta={conta}
                  saving={paying === conta.custo_id}
                  onPay={() => void pagar(conta.custo_id)}
                />
              ))}
            </ul>
            {resumo.vencimentos.length === 0 && (
              <p className="todo-list__note">
                <CircleCheck aria-hidden="true" />
                Nenhuma conta vence nos próximos {plural(resumo.dias_de_aviso, 'dia', 'dias')}.
              </p>
            )}
          </section>

          <section className="resumo-numbers" aria-label="Indicadores principais">
            <Metric
              icon={<Beef aria-hidden="true" />}
              label="Cabeças em estoque"
              value={String(resumo.cabecas_em_estoque)}
              note={`em ${resumo.registros_com_saldo} ${
                resumo.registros_com_saldo === 1 ? 'lote ou animal' : 'lotes e animais'
              } com saldo`}
            />
            <Metric
              icon={<WalletCards aria-hidden="true" />}
              label="Custos do mês"
              value={money(monthTotal)}
              note={`lançados em ${monthName} · ${monthCount} ${monthCount === 1 ? 'lançamento' : 'lançamentos'}`}
            />
            <Metric
              icon={<Scale aria-hidden="true" />}
              label="Custo acumulado"
              value={money(Number(resumo.custo_acumulado))}
              note="dos lotes com animais: compra dos animais mais os gastos lançados"
            />
            {netMargin === null ? (
              <Metric
                icon={<TrendingUp aria-hidden="true" />}
                label="Margem líquida das vendas"
                value="—"
                note="sem vendas ainda"
              />
            ) : (
              <Metric
                icon={<TrendingUp aria-hidden="true" />}
                label="Margem líquida das vendas"
                value={money(Math.abs(netMargin))}
                sign={netMargin < 0 ? '−' : '+'}
                tone={netMargin < 0 ? 'loss' : 'gain'}
                onHelp={() => setHelpOpen(true)}
              >
                <AggregateMarginNote records={lotsStillSelling} onHelp={() => setHelpOpen(true)} />
              </Metric>
            )}
          </section>

          <section className="resumo-lots" id="seus-lotes" aria-labelledby="resumo-lotes">
            <div className="resumo-section-head">
              <div>
                <h2 id="resumo-lotes">Seus lotes</h2>
                <p>
                  {quote
                    ? `Quanto cada lote já custou e se vender hoje, a ${money(quote.value)} por arroba, cobre esse custo.`
                    : 'Quanto cada lote já custou e o preço mínimo da arroba para não ter prejuízo.'}
                </p>
              </div>
              <Link className="text-link" to={`${base}/rebanho`}>
                Ver o rebanho
              </Link>
            </div>
            <ul className="status-summary" aria-label="Lotes e animais por status">
              {statusOrder.map((status) => {
                const count = resumo.registros_por_status[statusDaApi[status]] ?? 0
                if (!count) return null
                return (
                  <li key={status}>
                    <Link
                      to={`${base}/rebanho?status=${encodeURIComponent(status)}`}
                      aria-label={`${count} ${count === 1 ? 'registro' : 'registros'} em ${status}. Ver no Rebanho`}
                    >
                      <b>{count}</b> {status.toLowerCase()}
                    </Link>
                  </li>
                )
              })}
            </ul>
            {withBalance.length === 0 ? (
              <p className="resumo-empty-line">Nenhum lote ou animal com saldo agora.</p>
            ) : (
              <ul className="lot-rows">
                {withBalance.map((record) => (
                  <li key={record.slug}>
                    <LotRow record={record} quote={quote} to={`${base}/rebanho/${record.slug}`} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          <div className="resumo-secondary">
            {recursoLigado('custosPrevistos') && (
              <section className="resumo-panel" aria-labelledby="resumo-previstos">
                <div className="resumo-section-head">
                  <div>
                    <h2 id="resumo-previstos">Gastos previstos</h2>
                    <p>Próximos 30 dias. Só entram no custo depois de confirmados.</p>
                  </div>
                  <Link
                    className="text-link"
                    to={`${base}/custos?aba=${recursoLigado('projecaoDeSaidas') ? 'projecao' : 'confirmar'}`}
                  >
                    Ver todos
                  </Link>
                </div>
                {upcoming.length ? (
                  <>
                    <div className="expense-list">
                      {upcoming.map((item) => {
                        const Icon = categoryIcons[item.categoria] ?? Wheat
                        return (
                          <div className="expense-row" key={item.custo_id}>
                            <time dateTime={item.data_prevista}>
                              {isoParaBr(item.data_prevista).slice(0, 5)}
                            </time>
                            <Icon aria-hidden="true" />
                            <div>
                              <strong>{item.descricao}</strong>
                              <span>
                                {item.categoria} · {item.registro}
                              </span>
                            </div>
                            <b>{money(Number(item.valor))}</b>
                          </div>
                        )
                      })}
                    </div>
                    <div className="expense-total">
                      <span>Total previsto</span>
                      <strong>{money(upcomingTotal)}</strong>
                    </div>
                  </>
                ) : (
                  <p className="resumo-empty-line">Nenhum gasto previsto para os próximos 30 dias.</p>
                )}
              </section>
            )}
            {recursoLigado('evolucaoDoCustoMensal') && (
              <section className="resumo-panel chart-panel" aria-labelledby="resumo-evolucao">
                <div className="resumo-section-head">
                  <div>
                    <h2 id="resumo-evolucao">Evolução do custo mensal</h2>
                    <p>Últimos 6 meses</p>
                  </div>
                  <div className="chart-legend">
                    <i /> Confirmado <i /> Previsto
                  </div>
                </div>
                <div className="line-chart">
                  <div className="chart-y">
                    <span>20 mil</span>
                    <span>10 mil</span>
                    <span>0</span>
                  </div>
                  <svg
                    viewBox="0 0 760 190"
                    role="img"
                    aria-label="O custo mensal confirmado cresceu de maio a outubro"
                  >
                    <path className="chart-gridline" d="M0 20H760M0 92H760M0 164H760" />
                    <path
                      className="chart-area"
                      d="M0 138 C70 124 90 132 145 108 S235 112 300 78 S395 90 455 58 S550 85 610 47 S700 55 760 28 V164 H0Z"
                    />
                    <path
                      className="chart-line"
                      d="M0 138 C70 124 90 132 145 108 S235 112 300 78 S395 90 455 58 S550 85 610 47 S700 55 760 28"
                    />
                    <path className="chart-predicted" d="M610 47 C675 42 720 32 760 28" />
                    {[
                      ['0', '138'],
                      ['145', '108'],
                      ['300', '78'],
                      ['455', '58'],
                      ['610', '47'],
                      ['760', '28'],
                    ].map(([cx, cy]) => (
                      <circle key={cx} cx={cx} cy={cy} r="5" />
                    ))}
                  </svg>
                  <div className="chart-x">
                    <span>Mai</span>
                    <span>Jun</span>
                    <span>Jul</span>
                    <span>Ago</span>
                    <span>Set</span>
                    <span>Out</span>
                  </div>
                </div>
              </section>
            )}
            <section className="resumo-panel" aria-labelledby="resumo-categorias">
              <div className="resumo-section-head">
                <div>
                  <h2 id="resumo-categorias">Onde o dinheiro foi gasto</h2>
                  <p>Custos confirmados dos lotes com animais, sem a compra dos animais.</p>
                </div>
              </div>
              <div className="donut-layout">
                <div
                  className="donut"
                  style={{ ...(donutGradient ? { background: donutGradient } : {}), ...donutSize(money(confirmedTotal)) }}
                  role="img"
                  aria-label={`${money(confirmedTotal)} em custos confirmados, por categoria`}
                >
                  <div>
                    <span>Total</span>
                    <strong>{money(confirmedTotal)}</strong>
                  </div>
                </div>
                <ul>
                  {donutRows.length === 0 && <li>Nenhum custo lançado nos lotes com animais.</li>}
                  {donutRows.map(([category, value], index) => (
                    <li key={category}>
                      <i className="dot" style={{ background: donutColors[index] }} aria-hidden="true" />
                      <span>
                        {category} · <span className="donut-amount">{money(value)}</span>
                      </span>
                      <strong>{Math.round((value / confirmedTotal) * 100)}%</strong>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          </div>
        </div>
      ) : null}

      <Modal open={helpOpen} onClose={() => setHelpOpen(false)} title="Como calculamos">
        <CalculationContent />
      </Modal>
      <Toast
        message={toast?.texto ?? null}
        tone={toast?.erro ? 'error' : 'success'}
        onClose={() => setToast(null)}
      />
    </AppShell>
  )
}

/** Cotação de referência no topo do Resumo: o preço da arroba que vale para os comparativos. */
function QuoteNow({
  quote,
  market,
  stale,
  base,
}: {
  quote: QuoteInfo | null
  market: string
  stale: boolean
  base: string
}) {
  if (quote === null) {
    return (
      <aside className="quote-now quote-now--missing" aria-label="Cotação de referência">
        <span className="quote-now__label">Arroba do boi gordo</span>
        <strong className="quote-now__value">Sem cotação</strong>
        <small>Nenhuma cotação de {market} registrada.</small>
      </aside>
    )
  }
  const quando = quote.age === 0 ? 'hoje' : quote.age === 1 ? 'há 1 dia' : `há ${quote.age} dias`
  return (
    <aside className={`quote-now ${stale ? 'quote-now--stale' : ''}`} aria-label="Cotação de referência">
      <span className="quote-now__label">
        {quote.category} em {quote.market}
      </span>
      <strong className="quote-now__value">
        {money(quote.value)} <small>por arroba</small>
      </strong>
      <small>
        registrada em {quote.date.slice(0, 5)}, {quando} · {quote.source}
      </small>
      {stale && (
        <span className="quote-now__stale">
          <AlertTriangle aria-hidden="true" /> Pode estar desatualizada
        </span>
      )}
      <Link className="quote-now__link" to={`${base}/mercado`}>
        Ver cotações
      </Link>
    </aside>
  )
}

function TodoItem({
  tone,
  icon,
  title,
  text,
  action,
}: {
  tone: 'loss' | 'attention' | 'neutral'
  icon: ReactNode
  title: string
  text: string
  action: ReactNode
}) {
  return (
    <li className={`todo-item todo-item--${tone}`}>
      <span className="todo-item__icon">{icon}</span>
      <div className="todo-item__text">
        <strong>{title}</strong>
        <span>{text}</span>
      </div>
      <div className="todo-item__action">{action}</div>
    </li>
  )
}

function BillItem({ conta, saving, onPay }: { conta: VencimentoApi; saving: boolean; onPay: () => void }) {
  const dias = conta.dias_para_vencer
  const vencida = dias < 0
  const valor = reais(Number(conta.valor))
  const data = isoParaBr(conta.data_vencimento).slice(0, 5)
  return (
    <TodoItem
      tone={vencida ? 'loss' : 'neutral'}
      icon={vencida ? <AlertTriangle aria-hidden="true" /> : <CalendarClock aria-hidden="true" />}
      title={`${conta.descricao} · ${conta.registro}`}
      text={
        vencida
          ? `Vencida em ${data}, há ${plural(-dias, 'dia', 'dias')} · ${valor}`
          : dias === 0
            ? `Vence hoje · ${valor}`
            : `Vence em ${data} · ${valor}`
      }
      action={
        <Button variant="secondary" disabled={saving} onClick={onPay}>
          {saving ? 'Salvando…' : 'Marcar como pago'}
        </Button>
      }
    />
  )
}

/**
 * Um lote com saldo: o custo até agora e a situação de venda (RF27, RN28), em frase.
 * A situação usa cor, ícone e palavras juntos: a cor nunca é a única pista.
 */
function LotRow({ record, quote, to }: { record: LivestockRecord; quote: QuoteInfo | null; to: string }) {
  const diff = quote ? record.quoteDifference : null
  let tone: 'gain' | 'loss' | 'even' | 'unknown' = 'unknown'
  let headline: string
  let detail: string
  let Icon = CircleHelp
  if (record.breakEven === null) {
    headline = 'Sem peso para comparar'
    detail = 'Informe o peso para ver se a venda cobre o custo.'
  } else if (diff === null || !quote) {
    headline = `Equilíbrio de ${reais(record.breakEven)} por arroba`
    detail = 'Registre a cotação para comparar com o preço de hoje.'
  } else if (diff < 0) {
    tone = 'loss'
    Icon = ArrowDownRight
    headline = 'Vender hoje dá prejuízo'
    detail = `O lote precisa de ${reais(record.breakEven)} por arroba; a cotação está ${reais(Math.abs(diff))} abaixo.`
  } else if (diff === 0) {
    tone = 'even'
    Icon = Minus
    headline = 'Vender hoje empata'
    detail = `A cotação é igual ao equilíbrio de ${reais(record.breakEven)} por arroba.`
  } else {
    tone = 'gain'
    Icon = ArrowUpRight
    headline = 'Vender hoje cobre o custo'
    detail = `Sobram ${reais(diff)} por arroba acima do equilíbrio de ${reais(record.breakEven)}.`
  }
  return (
    <Link className="lot-row" to={to}>
      <span className="lot-row__name">
        <strong>{record.name}</strong>
        <small>
          {plural(record.balance, 'cabeça', 'cabeças')} · {reais(record.costPerHead)} por cabeça
        </small>
      </span>
      <span className="lot-row__cost">
        <small>Custo acumulado</small>
        <b>{reais(record.accumulatedCost)}</b>
      </span>
      <span className={`lot-verdict lot-verdict--${tone}`}>
        <Icon aria-hidden="true" />
        <span>
          <strong>{headline}</strong>
          <small>{detail}</small>
        </span>
      </span>
      <ChevronRight className="lot-row__chevron" aria-hidden="true" />
    </Link>
  )
}

function Metric({
  icon,
  label,
  value,
  note,
  sign,
  tone,
  onHelp,
  children,
}: {
  icon: ReactNode
  label: string
  value: string
  note?: string
  sign?: string
  tone?: 'gain' | 'loss'
  onHelp?: () => void
  children?: ReactNode
}) {
  const isMoney = value.startsWith('R$ ')
  return (
    <article className={`resumo-metric ${tone ? `resumo-metric--${tone}` : ''}`}>
      <div className="resumo-metric__top">
        <span>
          {icon}
          {label}
        </span>
        {onHelp && (
          <button className="icon-button" onClick={onHelp} aria-label="Como calculamos a margem">
            <CircleHelp aria-hidden="true" />
          </button>
        )}
      </div>
      <strong className="resumo-metric__value">
        {sign && <b>{sign}</b>}
        {isMoney ? (
          <>
            <i>R$</i> {value.slice(3)}
          </>
        ) : (
          value
        )}
      </strong>
      {children ?? <small>{note}</small>}
    </article>
  )
}
