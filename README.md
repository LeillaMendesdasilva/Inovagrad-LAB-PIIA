# LAB-PIIA

Back-end (Node.js + Express + PostgreSQL) e front-end (React + Vite) para o
projeto de iniciação científica LAB-PIIA / EconoGraph: cadastro e login de
alunos por RA + equipe, e um tutor de IA que orienta em vez de entregar
respostas prontas.

## Estrutura

```
lab-piia/
├── server.js               # servidor Express (rotas de API)
├── db.js                   # conexão com o PostgreSQL
├── schema.sql               # script SQL para criar as tabelas
├── package.json
├── .env.example              # copie para .env e preencha
└── frontend/                 # front-end React (Vite) -- telas de login/cadastro/chat
    ├── index.html
    ├── package.json
    ├── .env.example
    └── src/
        ├── App.tsx
        ├── main.tsx
        ├── index.css
        ├── lib/api.ts         # chamadas fetch para o backend
        └── components/
            ├── LoginPage.tsx
            ├── RegisterPage.tsx
            └── Dashboard.tsx
```

## 1. Pré-requisitos

- Node.js 18+
- PostgreSQL instalado e rodando

## 2. Criar o banco de dados

```bash
createdb lab_piia
psql -U seu_usuario -d lab_piia -f schema.sql
```

> Se você já criou o banco pelo pgAdmin (com outro nome, ex.: `IA`), pode
> pular o `createdb` e rodar só o `psql ... -f schema.sql` apontando pro
> banco que já existe.

Isso cria as tabelas:
- `cursos` e `equipes` — populam os dropdowns do cadastro (edite os valores
  de exemplo para os cursos/equipes reais da sua instituição).
- `users` — nome completo, RA, e-mail, curso e equipe do aluno. **Não há
  senha**: o login é feito só por RA + equipe (veja a observação de
  segurança na seção 8).
- `session` — usada pelo `connect-pg-simple` para manter o usuário logado.
- `conversas` — log de cada pergunta do aluno e a resposta da IA, incluindo
  o resultado da auditoria (seção 7).

> Todos os `CREATE TABLE` usam `IF NOT EXISTS`, então rodar o `schema.sql`
> de novo não apaga dados existentes.

## 3. Configurar variáveis de ambiente do backend

```bash
cp .env.example .env
```

Edite o `.env`:

```
DATABASE_URL=postgres://usuario:senha@localhost:5432/lab_piia
SESSION_SECRET=uma_string_bem_grande_e_aleatoria
PORT=3000
CORS_ORIGIN=http://localhost:5173
OPENAI_API_KEY=sk-sua_chave_aqui
```

## 4. Instalar dependências e rodar o backend

```bash
npm install
npm start
```

O backend sobe em `http://localhost:3000` (é só a API — as telas de verdade
ficam no front-end React).

## 5. Rodar o front-end (React + Vite)

Em **outro terminal**, entre na pasta `frontend/`:

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

Isso abre o front-end em `http://localhost:5173`, já configurado para
conversar com o backend em `http://localhost:3000` (variável
`VITE_API_URL` no `frontend/.env`).

> **Importante**: backend (porta 3000) e front-end (porta 5173) precisam
> estar rodando ao mesmo tempo, em terminais separados.

## 6. Fluxo da aplicação

1. **Cadastro** (tela "Criar Conta"): cria um usuário com nome completo,
   RA, e-mail institucional, curso e equipe.
2. **Login** (tela "Bem-vindo de volta"): só pede RA + equipe. Se conferir,
   cria uma sessão (guardada no Postgres) e leva pro dashboard/chat.
3. **Dashboard / chat**: confere se existe sessão válida (`GET /api/me`) ao
   carregar; se não houver, volta pro login. Cada pergunta chama `POST /api/ask`.
4. **Logout**: chama `POST /api/logout`, destrói a sessão e volta ao login.

## 7. Integração com a IA (API da OpenAI) e camada de auditoria

O endpoint `/api/ask` em `server.js` chama a API da OpenAI (modelo
`gpt-4o-mini`) com um **prompt de sistema** (`SYSTEM_PROMPT`) que instrui o
modelo a agir como tutor socrático: orientar com perguntas e conceitos, sem
entregar a resposta pronta — mesmo se o aluno insistir.

Depois, uma **segunda chamada** (`auditarResposta`) audita essa resposta e
devolve `{"vazou": true/false, "motivo": "..."}`. Se `vazou = true`, uma
terceira chamada (`reescreverResposta`) pede pro tutor reescrever antes de
entregar ao aluno; se isso falhar, um texto de fallback genérico é usado no
lugar. Nada disso é 100% à prova de jailbreak, mas reduz bastante o risco —
detalhe importante para o relatório/artigo.

Cada linha da tabela `conversas` guarda `vazou_detectado`,
`motivo_auditoria` e `reescrita_aplicada`, o que dá uma métrica direta pro
seu trabalho: **taxa de vazamento** = vazamentos detectados ÷ total de
perguntas auditadas.

```sql
SELECT
  COUNT(*) FILTER (WHERE vazou_detectado = true) AS total_vazamentos,
  COUNT(*) FILTER (WHERE vazou_detectado IS NOT NULL) AS total_auditadas,
  ROUND(
    100.0 * COUNT(*) FILTER (WHERE vazou_detectado = true)
    / NULLIF(COUNT(*) FILTER (WHERE vazou_detectado IS NOT NULL), 0), 2
  ) AS taxa_vazamento_pct
FROM conversas;
```

**Limitações a mencionar no relatório**: o auditor é o mesmo tipo de modelo
que o tutor, então herda as mesmas limitações de um LLM (pode errar o
julgamento em casos ambíguos). Para maior rigor: usar um modelo
diferente/maior só para auditoria, fazer avaliação humana de uma amostra
marcada como "não vazou" (pra medir falso negativo), ou rodar a auditoria
duas vezes e só aceitar quando concordam.

## 8. Log de conversas

Toda pergunta e resposta é gravada em `conversas` (`user_id`, `pergunta`,
`resposta`, `modelo`, `vazou_detectado`, `motivo_auditoria`,
`reescrita_aplicada`, `criado_em`). O endpoint `GET /api/historico` devolve
as últimas 50 conversas do usuário logado.

Consultas úteis para a análise do trabalho:

```sql
-- Quantas perguntas cada aluno fez
SELECT u.nome_completo, COUNT(*) AS total_perguntas
FROM conversas c
JOIN users u ON u.id = c.user_id
GROUP BY u.nome_completo
ORDER BY total_perguntas DESC;

-- Conversas onde a chamada à IA falhou (resposta NULL)
SELECT * FROM conversas WHERE resposta IS NULL;

-- Perguntas por dia (pra ver picos de uso, ex.: perto de provas)
SELECT DATE(criado_em) AS dia, COUNT(*) AS total
FROM conversas
GROUP BY dia
ORDER BY dia;
```

**Sobre privacidade/LGPD**: você está guardando o conteúdo das perguntas dos
alunos vinculado ao usuário — isso é dado pessoal. Dependendo do contexto de
uso real, pode ser necessário consentimento explícito e uma política de
retenção/exclusão desses dados.

## 9. Observações de segurança para o relatório

- **Login sem senha (RA + equipe)**: RA costuma ser um número
  semi-público (colegas, secretaria e listas de chamada têm acesso a ele).
  Nesse desenho, quem souber o RA de alguém + a equipe da pessoa consegue
  entrar na conta dela. Aceitável para uma ferramenta interna de baixo
  risco, mas vale documentar essa limitação no relatório.
- A sessão fica em cookie `httpOnly`, o que dificulta acesso via
  JavaScript malicioso (mitiga XSS roubando cookie de sessão).
- Para produção real, também seria recomendado: HTTPS
  (`cookie.secure = true`), limite de tentativas de login (rate limiting),
  e validação/sanitização mais robusta de entrada.
