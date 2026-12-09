# Publicação do Baixagro: Render + Neon + Brevo

Decisão e motivos da hospedagem gratuita: [ADR 0008](adr/0008-fotos-no-banco-e-hospedagem-gratuita.md).

```
Navegador ──> baixagro-web (Render, estático) ──rewrite──> baixagro-api (Render, Docker) ──> Neon (PostgreSQL)
              mesma origem: /auth, /properties, /health                                  │   dados + fotos (bytea)
                                                                                         └──> Brevo (e-mail)
```

Nenhuma credencial fica no repositório. Os campos abaixo são preenchidos no painel de cada serviço.

## 1. Neon (banco)

1. Crie um projeto novo, só do Baixagro (PostgreSQL 16), com o banco `baixagro` e um usuário próprio.
2. Copie a connection string **pooled** (host com `-pooler`), troque o início para
   `postgresql+psycopg://` e termine com `?sslmode=require`:
   `postgresql+psycopg://<usuario>:<senha>@<host>-pooler.<regiao>.aws.neon.tech/baixagro?sslmode=require`

## 2. Brevo (e-mail de recuperação de senha)

1. Valide um remetente em **Senders, Domains & Dedicated IPs** (ex.: `Baixagro <seu.email@dominio>`).
2. Gere uma chave em **SMTP & API > API Keys**. O envio é por HTTPS, porque a Render gratuita bloqueia SMTP.

## 3. Render (Blueprint)

1. **New > Blueprint** e aponte para este repositório (branch `main`). O `render.yaml` cria
   `baixagro-api` e `baixagro-web`, no plano **Free**.
2. Preencha as variáveis de `baixagro-api`:

   | Variável | Valor |
   | --- | --- |
   | `DATABASE_URL` | connection string do passo 1 |
   | `FRONTEND_ORIGINS` | `https://baixagro-web.onrender.com` (sem barra no final) |
   | `PUBLIC_URL` | o mesmo endereço do front-end (links dos e-mails) |
   | `BREVO_API_KEY` | chave do passo 2 |
   | `SMTP_FROM` | remetente validado no passo 2 |
   | `SECRET_KEY` | gerada pela Render |

3. Se a Render acrescentar sufixo ao nome da API (ex.: `baixagro-api-x1y2`), ajuste os `destination`
   das rotas em `render.yaml` (ou em **baixagro-web > Redirects/Rewrites**).
4. A API roda `alembic upgrade head` ao subir: o esquema é criado sozinho no banco vazio.

## 4. Verificação depois do deploy

1. `https://baixagro-web.onrender.com/health` responde `ok` (passa pelo rewrite).
2. Cadastre-se, entre e **espere 16 minutos**: a sessão deve renovar sem pedir login. Isso prova que o
   cookie de refresh atravessa o rewrite (ADR 0001).
3. Peça "Esqueci minha senha" e confira se o e-mail chega com o link do `PUBLIC_URL`.
4. Envie uma foto de nota de cerca de 8 MB e baixe-a de volta.

## Limites do plano gratuito

- **Render API:** dorme após 15 min sem tráfego; o primeiro acesso depois disso leva cerca de 1 minuto.
- **Neon:** suspende a computação após 5 min parado e tem cota de armazenamento (as fotos contam).
- **Brevo:** cota diária de e-mails do plano gratuito.
- **Backup:** `pg_dump "postgresql://..." > backup.sql` com a `DATABASE_URL` sem `+psycopg`.
