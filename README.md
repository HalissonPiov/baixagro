<p align="center">
  <img src="docs/design/baixagro-kit-identidade/02-logotipos/baixagro-horizontal-verde.svg" alt="Baixagro" width="420">
</p>

# Baixagro

Saiba quanto custa cada boi e venda na hora certa. Controle o rebanho, registre cada gasto e compare o seu custo com a cotação do boi gordo.

## O que o Baixagro faz

- **Saiba o que tem no pasto.** Cadastre o gado por lote ou por cabeça e veja o saldo de cada lote.
- **Saiba quanto gastou.** Fotografe a nota no celular e lance cada gasto (ração, remédio, pasto) no lote ou no animal certo.
- **Saiba quanto investiu.** Veja o custo acumulado de cada animal e lote, separado por categoria.
- **Saiba quanto voltou.** Compare o investimento com o valor da venda: custo por arroba, ponto de equilíbrio e margens de cada venda.
- **Saiba quando vender.** Compare a cotação com o seu custo e simule preço, peso e data antes de fechar.
- **Planeje o mês.** Programe os gastos que se repetem e veja o que vence antes do boleto chegar.

| Lance cada gasto | Exemplos |
| --- | --- |
| Compra dos animais | aquisição de bezerros e garrotes |
| Ração e suplementos | sal mineral, ração, silagem |
| Medicamentos e vacinas | vermífugo, aftosa, carrapaticida |
| Locação de pasto | aluguel da área onde o gado fica |
| Outros | frete, manutenção, mão de obra e as categorias que você criar |

## Sobre o projeto

| | |
| --- | --- |
| Para quem | Produtor de pecuária de corte familiar e quem gere a propriedade com ele. Pensado para quem tem pouca afinidade com tecnologia e usa o celular no campo. |
| Tecnologia | React, TypeScript e Vite no front-end; FastAPI, SQLAlchemy, Alembic e PostgreSQL no back-end; Docker e GitHub Actions. |
| Hospedagem | Render (API e front-end), Neon (PostgreSQL) e Brevo (e-mail). Passo a passo em [docs/deploy.md](docs/deploy.md). |

## Identidade visual

O kit da marca fica em [docs/design/baixagro-kit-identidade](docs/design/baixagro-kit-identidade) (símbolo, logotipos, favicons e ícones de app). No sistema, os arquivos usados ficam em `frontend/public/brand`:

| Uso | Arquivo |
| --- | --- |
| Menu lateral (fundo azul-marinho) | `baixagro-logo-branco.svg` |
| Menu recolhido | `baixagro-icone-branco.svg` |
| Login e cadastro (fundo verde) | `baixagro-logo-branco-mono.svg` |
| Fundos claros | `baixagro-logo.svg` e `baixagro-icone.svg` |
| Favicon e ícones de app | `frontend/public/favicon.ico` e, em `brand`, `apple-touch-icon.png`, `pwa-192.png` e `pwa-512.png` |

<br>

## Para quem desenvolve

Decisões de arquitetura ficam em [docs/adr](docs/adr). O modelo relacional está em `db/`, com a validação em [docs/db/modelo-de-dados.md](docs/db/modelo-de-dados.md). Documentos de fases anteriores ficam em `docs/artefatos-passados`, só para consulta.

## Execução local

Pré-requisitos: Node.js 22+, pnpm (ou `corepack enable`), Python 3.12+ e Docker.

~~~
cp .env.example .env          # preencha POSTGRES_PASSWORD e SECRET_KEY
docker compose up -d db

cd backend
cp .env.example .env          # DATABASE_URL com a mesma senha do .env da raiz
python -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"
alembic upgrade head
uvicorn app.main:app --reload
~~~

O usuário e o banco locais se chamam `baixagro`. A senha não tem valor padrão: gere uma com `python -c "import secrets; print(secrets.token_urlsafe(24))"` e use a mesma no `.env` da raiz e no `backend/.env`.

Em outro terminal:

~~~
cd frontend
cp .env.example .env
pnpm install
pnpm dev
~~~

O front-end abre em http://localhost:5173. O Vite encaminha as rotas da API (`/auth`, `/properties` e `/health`) para http://localhost:8000 (proxy, ADR 0001); para outra porta, ajuste `API_PROXY_TARGET` em frontend/.env. A documentação interativa da API fica em http://localhost:8000/docs.

## Docker

~~~
cp .env.example .env
docker compose up -d --build
~~~

O compose sobe PostgreSQL, API (que aplica as migrations na subida) e o app, em http://localhost:3000. Use `--build` depois de mudar o código ou trocar de branch. Portas em uso por outro projeto: defina `API_PORT` e `WEB_PORT` no .env da raiz. Para não publicar a porta 5432 do banco no computador, crie um `docker-compose.override.yml` local com:

~~~
services:
  db:
    ports: !reset []
~~~

As fotos das notas ficam no volume privado `fotos-notas` e só saem pela API autenticada (ADR 0006).

## Verificações

As mesmas verificações rodam no GitHub Actions a cada push em main e develop e em pull requests.

Os testes marcados com `db` usam um PostgreSQL real: o banco `baixagro_test` é criado no servidor do `DATABASE_URL` de `backend/.env` e recriado pela migration a cada execução (outro endereço pode ser informado em `TEST_DATABASE_URL`). Localmente, só são pulados quando o banco está fora do ar.

~~~
cd backend && ruff check . && ruff format --check . && pytest
cd frontend && pnpm test && pnpm build
~~~

## Fluxo de trabalho

O repositório segue Gitflow: main recebe apenas versões entregues, develop integra as novas alterações e cada funcionalidade nasce em feature/nome-curto a partir de develop. As mensagens de commit seguem Conventional Commits (feat, fix, docs, chore, ci, refactor, test).
