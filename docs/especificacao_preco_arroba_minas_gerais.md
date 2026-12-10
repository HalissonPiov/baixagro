# Especificação de Desenvolvimento — Preço da Arroba por Região de Minas Gerais

**Projeto:** Baixagro
**Funcionalidade:** Mapa regional do preço da arroba do boi gordo em Minas Gerais
**Status:** Revisão 2 (09/12/2026). Substitui a versão que dependia da CONAB.
**Escopo geográfico inicial:** Minas Gerais (MG)

> Esta revisão decorre da validação da versão anterior. A fonte principal planejada (CONAB) não pôde ser confirmada como viável: não foi comprovado que a série de boi gordo exista com recorte regional, a consulta pública tem reCAPTCHA e limite de 4 semanas por pesquisa, e os termos publicados proíbem a comercialização das informações e citam a licença CC BY-ND 3.0. A CONAB passa a ser fonte opcional futura, condicionada a resposta formal (seção 3.4).

---

## 1. Contexto e objetivo

Exibir no Baixagro um mapa interativo de Minas Gerais, dividido em regiões, indicando o preço da arroba do boi gordo nas regiões em que houver dado real, com a origem de cada valor claramente identificada.

O usuário deve poder:

- ver quais regiões têm e quais não têm dado;
- selecionar uma região e consultar o valor, a data de referência e a fonte;
- ver o histórico da região, quando houver observações suficientes.

**Regra fundamental:** não inventar, estimar, interpolar nem copiar preço de região vizinha. Região sem dado aparece como "Sem dados".

**Regra de rotulagem:** valores de naturezas diferentes (preço praticado, referência fiscal) nunca são misturados em uma média nem pintados como se fossem a mesma coisa. Cada camada tem nome, legenda e aviso próprios.

---

## 2. Stack e diretrizes

Frontend React + TypeScript; API FastAPI; ORM SQLAlchemy; migrações Alembic; PostgreSQL (Neon); hospedagem Render. Não introduzir outra linguagem ou banco.

Seguir os padrões já existentes no repositório:

- nomes de tabelas, módulos e rotas em português (`cotacao`, `/properties/{id}/quotes`), camadas `api`, `application`, `domain`, `infrastructure`;
- enumerados como VARCHAR com CHECK (ADR 0005);
- toda mudança de schema por Alembic, nunca por `create_all()`;
- o frontend consome somente a API do próprio sistema;
- nenhuma consulta a fonte externa a cada carregamento de tela.

---

## 3. Fontes de dados

### 3.1. Camada A — Preço praticado pelos produtores do Baixagro (principal)

Média da arroba efetivamente vendida, calculada a partir da tabela `venda` (campo `preco_arroba`, junto de `data_venda` e do registro de estoque), agregada por região geográfica imediata do IBGE.

Vantagens: dado real de mercado, sem licença de terceiros, sem parser, atualização automática.

Regras obrigatórias:

1. **Privacidade (LGPD):** nunca expor venda individual, propriedade, comprador ou produtor. Só valores agregados.
2. **Mínimo de amostra:** uma região só aparece se tiver vendas de pelo menos **N propriedades distintas** na janela (valor inicial sugerido: N = 3 propriedades e janela de 30 dias; calibrar depois). Abaixo disso, "Sem dados suficientes". O limite é do servidor e não pode ser contornado pelo cliente.
3. **Consentimento:** só entram vendas de propriedades que aceitaram, de forma explícita e revogável, contribuir com dados agregados e anônimos. Sem aceite, a propriedade não contribui (e continua podendo ver o mapa). Registrar data do aceite.
4. **Mesma natureza:** somente vendas de boi gordo em R$/@ de carcaça, excluindo vendas canceladas, com data válida e valor positivo. Outras categorias não entram.
5. **Preço médio:** média ponderada por arrobas vendidas, publicada com o número de propriedades e de vendas que a compõem. Não publicar mediana ou média simples junto da ponderada sem rótulo.
6. **Região da propriedade:** hoje `propriedade.municipio` é texto livre. É necessário capturar o **código IBGE do município** (campo novo, escolhido de lista) para associar a propriedade à região imediata. Propriedades sem código não contribuem. Não inferir região por texto.
7. **Cadastro vazio:** com poucos usuários o mapa ficará quase todo cinza. Isso é esperado e deve ser comunicado na interface; nenhum dado de preenchimento é inventado.

### 3.2. Camada B — Referência fiscal: Pauta Bovina da SEAPA-MG

A SEAPA-MG publica a Pauta Bovina, com valores mínimos por arroba por região, usados no cálculo do ICMS sobre gado bovino, atualizada até a primeira quinzena de cada mês, em parceria com Emater-MG, SEF, Faemg e Afrig.

Páginas de referência:

- https://www.mg.gov.br/agrodados/pauta-bovina
- https://www.mg.gov.br/agricultura/servico/consultar-pauta-bovina

Pontos que **precisam ser verificados antes de implementar** (Fase 0):

- se os valores são por arroba de boi gordo e em que unidade e base (carcaça ou vivo);
- qual a divisão territorial usada (SRF, município, região) e se há correspondência com as regiões imediatas do IBGE;
- periodicidade real e histórico disponível;
- termos de uso da publicação (reprodução com citação costuma ser permitida no gov.br; confirmar).

Regras:

- exibir sempre como **"Referência fiscal (pauta ICMS)"**, nunca como cotação ou preço de mercado;
- guardar mês de referência e documento de origem (nome e URL do PDF);
- entrada inicial **manual** por administrador, a partir do PDF, citando a SEAPA-MG. Parser de PDF só se a entrada manual se mostrar inviável, pois o layout pode mudar;
- se a divisão da pauta não corresponder às regiões imediatas, **não** preencher polígonos por aproximação: exibir a pauta como lista ou marcadores por praça.

### 3.3. Fontes descartadas

- **Cotação Pecuária da SEAPA-MG:** traz o indicador Esalq/B3, do Cepea, com licença restritiva. Não redistribuir.
- **Scot Consultoria, Datagro, Notícias Agrícolas:** fonte paga ou raspagem sem autorização. Não integrar.
- **Emater-MG:** não foi confirmada série atual de boi gordo por região. Reavaliar apenas se publicarem dado estruturado.

### 3.4. Fonte opcional futura: CONAB

Só integrar após resposta escrita da CONAB sobre: gratuidade, automação e frequência de acesso, permissão para armazenar e exibir, e uso em produto comercial. O Portal de Dados Abertos da CONAB e o arquivo real devem ser inspecionados antes. Até lá, nada da CONAB é coletado. A arquitetura (seção 5) já prevê um adaptador para isso sem refatorar o mapa.

---

## 4. Unidade geográfica e mapa

### 4.1. Malha

Regiões Geográficas Imediatas do IBGE: **70 regiões em MG**.

- Lista: `GET https://servicodados.ibge.gov.br/api/v1/localidades/estados/31/regioes-imediatas` (ex.: `310001 Belo Horizonte`).
- GeoJSON (testado em 09/12/2026, retornou 200, cerca de 170 KB em qualidade mínima):
  `GET https://servicodados.ibge.gov.br/api/v4/malhas/estados/MG?formato=application/vnd.geo+json&qualidade=minima&intrarregiao=regiao-imediata`

O GeoJSON deve ser **baixado uma vez e versionado no repositório** (ou servido por endpoint próprio), não consultado em tempo de execução, para não depender da disponibilidade da API do IBGE. Registrar o ano da malha. Conferir as propriedades de cada feature (espera-se o código da área) e os termos de uso do IBGE.

### 4.2. Associação

Preço e polígono se ligam pelo **código IBGE da região imediata**. Região sem observação fica neutra. Nunca atribuir valor de vizinha.

### 4.3. Comportamento visual

- Somente o território de MG.
- Seletor de camada: "Preço praticado (Baixagro)" e "Referência fiscal (pauta)". Uma camada por vez, cada uma com legenda e escala próprias.
- Escala de cores calculada sobre as observações válidas da camada e período exibidos; legenda com menor e maior valor e aviso de que as cores são relativas entre regiões com dado.
- Cor neutra para regiões sem dado; tooltip com nome, valor, período e número de propriedades (camada A) quando houver.
- Seleção por clique, teclado e leitores de tela (cada região deve ser focável e ter rótulo textual; a cor não pode ser a única forma de informação).
- Funcionar em telas pequenas.

### 4.4. Biblioteca

Sem tiles nem mapa de ruas. Preferir **SVG com projeção própria** (por exemplo `d3-geo`, só o módulo necessário) em vez de Leaflet, para manter o bundle pequeno. Hoje o frontend não tem biblioteca de mapa. A tela de Mercado já tem um mapa ilustrativo (`MarketPage.tsx`) que não usa dados reais; ele será **substituído** por este.

---

## 5. Arquitetura

```text
 vendas (venda) ──► agregador (camada A) ─┐
                                          ├─► tabela de observações regionais ─► FastAPI ─► React (mapa SVG)
 pauta SEAPA (entrada manual) ────────────┘
 [CONAB: adaptador futuro, desligado]
```

Separar, conforme o padrão do repositório: caso de uso de agregação (application), regras de amostra mínima e consentimento (domain), repositório (infrastructure/repositories), endpoints (api). Nada de lógica de agregação ou fonte externa dentro dos endpoints.

### 5.1. Atualização

- **Camada A:** recalculada por rotina interna (manual no MVP; agendada depois). Idempotente: reexecutar o mesmo período não duplica observações.
- **Camada B:** cadastrada manualmente a cada publicação mensal.
- O plano gratuito da Render não tem Cron Job; manter a rotina como comando interno executado manualmente ou por gatilho protegido, nunca como endpoint público sem autenticação.
- Falha de rotina não apaga os últimos dados válidos.

---

## 6. Modelo de dados (conceitual)

Ajustar nomes ao padrão do projeto. A tabela `cotacao` (cotação manual por propriedade, RF25) **permanece inalterada**; as observações regionais são separadas e globais, sem `propriedade_id`.

### 6.1. `observacao_regional_preco`

| Campo | Descrição |
|---|---|
| id | identificador |
| camada | `preco_praticado` ou `referencia_fiscal` (VARCHAR com CHECK) |
| regiao_codigo | código IBGE da região imediata, ou nulo se a fonte não tiver correspondência |
| praca_nome | nome da praça, quando a fonte não casar com região (referência fiscal) |
| valor_arroba | NUMERIC(10,2), nunca ponto flutuante |
| unidade | R$/@ |
| referencia_inicio / referencia_fim | período de referência (data do preço, não da coleta) |
| propriedades_distintas / vendas | tamanho da amostra (camada A) |
| fonte | texto, ex.: "Vendas dos produtores Baixagro", "SEAPA-MG, Pauta Bovina" |
| fonte_referencia | URL ou nome do documento de origem |
| criado_em | quando foi calculado ou cadastrado |

Restrição única por camada, região (ou praça), fonte e período. Índices por camada, região e período.

### 6.2. Consentimento e região da propriedade

- `propriedade`: campo novo com o código IBGE do município (e, se útil, da região imediata derivada de tabela de referência).
- `propriedade` (ou tabela própria): `contribui_dados_agregados` (boolean) e `contribuicao_aceita_em` (data), com possibilidade de revogar. A revogação passa a valer no próximo recálculo.

### 6.3. Tabela de referência de municípios

Mapa município → região imediata (fonte IBGE `localidades`), versionado, para derivar a região a partir do código do município.

### 6.4. Execuções

Registrar cada recálculo ou importação: início, fim, status, registros lidos e gravados, erro. Pode reutilizar a convenção de auditoria já existente, se adequada.

---

## 7. API interna

Seguir o roteamento atual do projeto. Propostas:

- `GET /market/regional-prices?camada=&referencia=` — observações por região, com metadados de fonte, período, amostra e `ultima_atualizacao`;
- `GET /market/regional-prices/regions/{codigo}/history` — série da região, ordenada por data de referência;
- `GET /market/regional-prices/metadata` — camadas disponíveis, fonte, unidade, período mais recente, frequência, mínimo de amostra e avisos de cobertura.

A API diferencia: dado disponível, região sem dado, amostra insuficiente, nenhum dado no período, erro interno. A API **nunca** devolve venda, propriedade ou produtor individual.

---

## 8. Interface

Seguir a linguagem visual atual da tela de Mercado.

- Título: **Preço da arroba por região**. Subtítulo com a camada, a fonte e o período.
- Mapa, legenda e indicação de regiões sem dado.
- Painel da região: nome, valor, unidade, camada, fonte, período, tamanho da amostra (camada A), variação em relação à observação anterior **comparável** (mesma camada, região, fonte e unidade; sem comparável, sem variação) e histórico quando houver.
- Estados: carregando, erro com nova tentativa, sem dado, sem histórico, dado desatualizado, região selecionada. Sem skeleton infinito.
- Avisos fixos: valores são referências e podem diferir da negociação na propriedade, não são oferta; a referência fiscal não é preço de mercado; o mapa reflete apenas produtores que contribuem e pode ter poucas regiões preenchidas.
- Linguagem simples, de campo, como nas demais telas.

---

## 9. Regras de negócio

1. Produto: boi gordo apenas; estado: MG apenas.
2. Não misturar camadas, nem fontes, em média ou cor única.
3. Não converter R$/kg em R$/@, nem peso vivo em carcaça, sem regra explícita e aprovada (ver RN18 e ADR 0007).
4. Não preencher região sem dado por interpolação ou vizinhança.
5. A data exibida é a de referência, nunca a de coleta; não rotular como "cotação de hoje".
6. Aplicar amostra mínima e consentimento no servidor.
7. Preservar o histórico agregado no banco.
8. Registrar a origem de cada observação.
9. Regra de desatualização definida com base na periodicidade real de cada camada (camada A: janela móvel; camada B: mensal). Não usar limite arbitrário.

---

## 10. Plano de implementação

### Fase 0 — Verificação (porta de saída)

- [ ] Inspecionar a Pauta Bovina: unidade, base, divisão territorial, periodicidade, termos.
- [ ] Verificar correspondência entre a divisão da pauta e as regiões imediatas.
- [ ] Baixar o GeoJSON das 70 regiões, conferir propriedades e termos do IBGE.
- [ ] Obter a lista município → região imediata.
- [ ] Decidir o mínimo de amostra (N) e a janela da camada A.
- [ ] Revisar o texto de consentimento com o responsável pelo produto.
- [ ] Atualizar o Documento-Requisitos pelo controle de mudanças (cotação externa estava fora do MVP).
- [ ] (Opcional) enviar consulta formal à CONAB e ler seus Dados Abertos.

**Saída:** pauta compreendida (ou descartada para polígonos), malha versionada e regras de privacidade aprovadas.

### Fase 1 — Dados

- [ ] Campos de município IBGE e consentimento; migrações Alembic.
- [ ] Tabela de observações e execuções.
- [ ] Agregador da camada A com amostra mínima e consentimento.
- [ ] Cadastro manual da camada B (restrito a administrador).
- [ ] Testes: privacidade, amostra mínima, idempotência, preservação de histórico.

### Fase 2 — API

- [ ] Três endpoints, schemas Pydantic e OpenAPI.
- [ ] Testes: região sem dado, amostra insuficiente, nenhum dado exposto individualmente, falha de rotina não apaga dados.

### Fase 3 — Frontend

- [ ] Mapa SVG a partir do GeoJSON versionado, substituindo o mapa ilustrativo.
- [ ] Seletor de camada, escala, legenda, tooltip, seleção por clique e teclado.
- [ ] Painel e histórico; estados vazios, de erro e desatualizado; avisos.
- [ ] Testes de renderização, acessibilidade básica e telas pequenas.

### Fase 4 — Validação

- [ ] Conferir amostras contra as vendas e contra o PDF da pauta.
- [ ] Testar revogação de consentimento e recálculo.
- [ ] Testar em Render + Neon (migração, CORS).
- [ ] Revisar avisos e registrar pendências de licença.

---

## 11. Testes mínimos

**Backend:** agregação ponderada correta; região abaixo da amostra não é publicada; propriedade sem consentimento ou sem código IBGE não contribui; venda cancelada e outras categorias excluídas; reexecução não duplica; histórico ordenado; variação só entre observações comparáveis; nenhuma resposta contém dado individual.

**Frontend:** região com dado recebe cor; região sem dado fica neutra; tooltip e painel mostram valor, período e fonte corretos; troca de camada muda legenda e escala; erro oferece nova tentativa; navegação por teclado; layout em tela pequena.

---

## 12. Decisões em aberto

1. Correspondência da Pauta Bovina com as regiões imediatas.
2. Valor de N e janela da camada A.
3. Texto e momento do consentimento (cadastro ou configurações).
4. Ano e termos de uso da malha do IBGE.
5. Frequência de recálculo e agendamento (manual no MVP; Cron Job exige plano pago na Render).
6. Se e quando consultar a CONAB.
7. Quem alimenta a pauta mensal (administrador e rotina de conferência).

---

## 13. Critérios de aceite

- [ ] Mapa íntegro de MG com as 70 regiões imediatas.
- [ ] Preço ligado ao polígono por código IBGE estável.
- [ ] Somente dados reais; regiões sem dado identificadas.
- [ ] Cada camada rotulada com fonte, unidade e período; referência fiscal não apresentada como preço de mercado.
- [ ] Amostra mínima e consentimento aplicados no servidor; nenhum dado individual exposto.
- [ ] Região selecionável com valor e histórico quando houver.
- [ ] Ingestão idempotente, com histórico no PostgreSQL.
- [ ] Migrações por Alembic; funcionamento em Render + Neon.
- [ ] Aviso de que os valores são referências e não ofertas.
- [ ] Limitações de cobertura e pendências de licença documentadas.

---

## 14. Referências

- IBGE — API de malhas: https://servicodados.ibge.gov.br/api/docs/malhas?versao=4
- IBGE — API de localidades: https://servicodados.ibge.gov.br/api/v1/localidades/estados/31/regioes-imediatas
- SEAPA-MG — Agrodados: https://www.mg.gov.br/agrodados
- SEAPA-MG — Pauta Bovina: https://www.mg.gov.br/agrodados/pauta-bovina
- SEAPA-MG — Consultar Pauta Bovina: https://www.mg.gov.br/agricultura/servico/consultar-pauta-bovina
- CONAB — Consulta de preços de mercado (fonte opcional futura): https://consultaprecosdemercado.conab.gov.br/

---

**Nota:** esta especificação define abordagem e contratos, mas não substitui a verificação da Fase 0 nem a auditoria do repositório antes de codificar.
