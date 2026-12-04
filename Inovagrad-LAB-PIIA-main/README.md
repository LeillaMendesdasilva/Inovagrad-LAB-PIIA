# IA do Genilso / EconoGraph

Projeto de iniciação científica com duas partes que dividem o mesmo login e
o mesmo banco:

- **EconoGraph**: questionário guiado de viabilidade econômica (VPL, ROI,
  payback, EBITDA), com estudos salvos no banco e compartilhados pela equipe.
- **Tutor IA**: chat com um tutor socrático (API da OpenAI) que orienta o
  aluno em vez de entregar a resposta pronta, com uma camada de auditoria.

Back-end em Node.js + Express + PostgreSQL; front-end em React (Vite +
Tailwind), na pasta `CSS-HTML/`.

## Estrutura

```
.
├── server.js               # servidor Express: sessão, front-end, tutor IA (/api/ask)
├── econograph-routes.js    # login, logout, /me, equipes, estudos, painel do professor
├── db.js                   # conexão com o PostgreSQL
├── cadastrar-usuario.js    # cadastro de alunos e professor pelo terminal
├── schema.sql              # cria/atualiza as tabelas
├── package.json
├── .env.example            # copie para .env e preencha
├── CSS-HTML/               # front-end React (EconoGraph)
│   ├── src/app/App.tsx     # telas: visão geral, questionário, resultado
│   ├── src/app/Login.tsx   # login de aluno e professor
│   ├── src/app/Tutor.tsx   # chat com o tutor
│   ├── src/app/estudo.ts   # campos do questionário e cálculos
│   ├── src/lib/api.ts      # todas as chamadas à API
│   └── src/styles/         # tema e estilos
└── public/                 # páginas antigas (HTML + JS puro), usadas só
    ├── login.html          # enquanto CSS-HTML/dist não existir
    ├── login.js
    ├── register.html       # apenas avisa que o cadastro é feito pelo responsável
    ├── chat.html
    ├── ia_do_genilso.js
    └── ia_do_genilso.css
```

## 1. Pré-requisitos

- Node.js 18+
- PostgreSQL instalado e rodando

## 2. Criar o banco de dados

```bash
createdb ia_genilso
psql -U seu_usuario -d ia_genilso -f schema.sql
```

Isso cria as tabelas:

- `users` — alunos (RA + equipe, sem senha) e professor (login + senha com
  hash `bcrypt`; a senha nunca é salva em texto puro).
- `equipes` — equipes `1` a `8`.
- `estudos` — estudos de viabilidade do EconoGraph, um por equipe e
  editados por todos os integrantes.
- `conversas` — log de cada pergunta ao tutor, a resposta e o resultado da
  auditoria (veja as seções 7 e 8).
- `session` — usada pelo `connect-pg-simple` para manter o usuário logado.

> O `schema.sql` pode ser executado de novo sem medo: usa `IF NOT EXISTS` e
> blocos que checam antes de criar, então só acrescenta o que falta e não
> apaga dados.

## 3. Configurar variáveis de ambiente

```bash
cp .env.example .env
```

Edite o `.env` com os seus valores. O servidor **não sobe** se faltar
`DATABASE_URL`, `SESSION_SECRET`, `APP_ORIGIN` ou `OPENAI_API_KEY`:

```
DATABASE_URL=postgres://usuario:senha@localhost:5432/ia_genilso
SESSION_SECRET=uma_string_bem_grande_e_aleatoria
OPENAI_API_KEY=sua_chave_da_openai
APP_ORIGIN=http://localhost:3000,http://localhost:5173
NODE_ENV=development
PORT=3000
```

`APP_ORIGIN` lista as origens de onde o navegador pode fazer POST/PUT
(proteção contra CSRF). Para testar com `curl`, envie o cabeçalho
`-H "Origin: http://localhost:3000"`.

**Nunca envie o `.env` para o GitHub** (ele já está no `.gitignore`).

## 3.1 Cadastrar alunos e professor

Não existe cadastro pelo site. O responsável cadastra pelo terminal:

```bash
# Aluno: RA (letra "a" + 7 números) e equipe
node cadastrar-usuario.js aluno a1234567 1

# Professor: defina PROFESSOR_INITIAL_PASSWORD no .env (mín. 12 caracteres),
# rode o comando e depois apague a variável do .env
node cadastrar-usuario.js professor professor
```

Equipes disponíveis: 1, 2, 3, 4, 5, 6, 7 e 8 (criadas pelo `schema.sql`).
O banco recusa qualquer RA fora do formato `a` + 7 números
(constraint `users_ra_formato_check`).

## 4. Instalar e rodar

```bash
# back-end
npm install

# front-end (EconoGraph)
cd CSS-HTML
npm install
npm run build      # gera CSS-HTML/dist
cd ..

npm start          # http://localhost:3000
```

Com `CSS-HTML/dist` gerado, o Express serve o EconoGraph em
`http://localhost:3000`. Enquanto `dist` não existir, ele mostra as páginas
antigas de `public/` (`/login.html` e `/chat.html`).

**Desenvolvimento com recarga automática:** rode `npm run dev` na raiz e, em
outro terminal, `npm run dev` dentro de `CSS-HTML/`, e abra
`http://localhost:5173`. O Vite encaminha `/api` para a porta 3000.

Verificar tipos do front-end: `npm run typecheck` dentro de `CSS-HTML/`.

## 5. Fluxo da aplicação

1. **Cadastro**: feito pelo responsável com `cadastrar-usuario.js` (seção 3.1).
2. **Login**, com duas abas:
   - **Aluno**: RA + equipe. Não tem senha. É identificação, não autenticação
     forte: quem souber o RA e a equipe de um aluno consegue entrar como ele.
   - **Professor**: login + senha (hash bcrypt).

   Se der certo, cria uma sessão (guardada no Postgres, válida por 4 horas).
   O login tem limite de 30 tentativas a cada 15 minutos.
3. **Visão geral**: o aluno vê os estudos da sua equipe; o professor vê todas
   as equipes e todos os estudos, somente leitura.
4. **Questionário** em 5 etapas (identificação, investimento, operação,
   critérios e revisão) e **resultado** com indicadores, gráficos,
   diagnóstico e exportação (CSV e PDF).
5. **Tutor IA**: chat com o tutor socrático (seção 6).
6. **Logout**: `POST /api/logout` destrói a sessão e volta para o login.

Os estudos são salvos no banco a cada "Avançar" e em "Salvar e sair". Todos
os integrantes da equipe editam o mesmo estudo; se dois salvarem ao mesmo
tempo, o segundo recebe um aviso (409) e pode carregar a versão mais recente.

## 5.1 Rotas da API

| Método | Rota | Quem pode | Descrição |
|---|---|---|---|
| GET | `/api/equipes` | Todos | Lista de equipes (formulário de login) |
| POST | `/api/login` | Todos | `{ra, equipe}` (aluno) ou `{login, senha}` (professor) |
| POST | `/api/logout` | Logado | Encerra a sessão |
| GET | `/api/me` | Logado | `{usuario: {id, login, ra, perfil, equipeId, equipe}}` |
| GET | `/api/estudos` | Logado | Aluno: estudos da equipe. Professor: todos |
| GET | `/api/estudos/:id` | Logado | Um estudo (aluno só da própria equipe) |
| POST | `/api/estudos` | Aluno | Cria estudo `{titulo, dados, etapa, status}` |
| PUT | `/api/estudos/:id` | Aluno | Atualiza; exige `versao` (409 se outro integrante salvou antes) |
| GET | `/api/professor/equipes` | Professor | Resumo por equipe |
| POST | `/api/ask` | Logado | Pergunta ao tutor (máx. 4000 caracteres, 10 por minuto) |
| GET | `/api/historico` | Logado | Últimas 50 conversas do usuário |

Não existe rota de exclusão. O professor só visualiza, não edita estudos.

## 6. Tutor IA (API da OpenAI)

O endpoint `/api/ask` em `server.js` chama a API da OpenAI (modelo
`gpt-4o-mini`, definido na constante `MODELO`). Para funcionar:

1. Crie uma chave em https://platform.openai.com/api-keys
2. Coloque em `OPENAI_API_KEY` no seu `.env`

### Memória da conversa

O tutor responde com perguntas, então precisa lembrar do que foi dito. A
cada pergunta, o servidor busca no banco as **últimas 6 trocas** do aluno
(até ~12 mil caracteres) e as envia junto para a IA. O histórico vem da
tabela `conversas`, pelo usuário da sessão, e nunca do navegador, para o
aluno não conseguir forjar falas do tutor. O auditor e a reescrita recebem
o mesmo contexto.

### Limite de tempo

Toda chamada à OpenAI passa pela função `chamarOpenAI`, com limite de
**30 segundos**. Se a IA não responder a tempo, o aluno recebe "A IA demorou
demais para responder" (HTTP 504) em vez de ficar esperando para sempre.

### Como o sistema evita que a IA "entregue a resposta"

O controle principal é o **prompt de sistema** (constante `SYSTEM_PROMPT` em
`server.js`), enviado junto com toda pergunta do aluno, mas nunca exposto ou
editável no front-end. Ele instrui o modelo a atuar como tutor socrático:
fazer perguntas que guiam o raciocínio, dar conceitos e exemplos análogos, mas
nunca entregar a resposta final pronta, mesmo se o aluno insistir.

Além do prompt, há uma **camada de auditoria** (seção 8), `temperature`
baixa (0.4) e o **log de todas as conversas** (seção 7).

**Isso não é uma garantia absoluta.** Modelos de linguagem podem ser
induzidos a ignorar instruções do sistema através de "jailbreaks" (pedidos
bem elaborados, roleplay, etc.). As camadas reduzem bastante a chance, mas
não eliminam 100%. Uma camada extra possível é a *Moderation API* da OpenAI
para bloquear conteúdo impróprio.

## 7. Log de conversas

Toda pergunta e resposta é gravada na tabela `conversas` (`user_id`,
`pergunta`, `resposta`, `modelo`, campos da auditoria e `criado_em`), dentro
do próprio `/api/ask`. O `GET /api/historico` devolve as últimas 50 conversas
do usuário logado, usadas pela aba "Tutor IA" para mostrar o histórico.

Consultas SQL úteis para a análise da IC:

```sql
-- Quantas perguntas cada aluno fez
SELECT u.login, COUNT(*) AS total_perguntas
FROM conversas c
JOIN users u ON u.id = c.user_id
GROUP BY u.login
ORDER BY total_perguntas DESC;

-- Conversas onde a chamada à IA falhou (resposta NULL)
SELECT * FROM conversas WHERE resposta IS NULL;

-- Perguntas por dia (pra ver picos de uso, ex.: perto de provas)
SELECT DATE(criado_em) AS dia, COUNT(*) AS total
FROM conversas
GROUP BY dia
ORDER BY dia;
```

**Sobre privacidade/LGPD**: o conteúdo das perguntas fica vinculado ao
aluno, então é dado pessoal. Dependendo do contexto (uso em escola ou
universidade de verdade), pode ser necessário consentimento explícito e uma
política de retenção/exclusão desses dados.

## 8. Camada de auditoria (dupla checagem)

Depois que o tutor responde, uma **segunda chamada à IA** (função
`auditarResposta` em `server.js`) recebe a pergunta, a resposta e o contexto
da conversa e devolve um JSON `{"vazou": true/false, "motivo": "..."}`
dizendo se a resposta entregou a solução pronta.

- Se `vazou = false` → a resposta do tutor é devolvida normalmente ao aluno.
- Se `vazou = true` → o servidor chama `reescreverResposta`, que pede pro
  próprio tutor reescrever a resposta anterior respeitando as regras, e é
  essa versão reescrita que vai para o aluno.
- Se a reescrita falhar, o aluno recebe uma resposta genérica
  (`RESPOSTA_FALLBACK`) em vez de qualquer coisa que possa ter vazado.
- Se a própria auditoria falhar (ex.: instabilidade da API), o sistema não
  bloqueia o aluno: ele recebe a resposta original e o campo
  `vazou_detectado` fica `NULL` no banco (auditoria indisponível, não
  "auditoria aprovou").

Cada linha da tabela `conversas` guarda:
- `vazou_detectado` — resultado da auditoria na 1ª resposta
- `motivo_auditoria` — justificativa curta dada pelo auditor
- `reescrita_aplicada` — se precisou reescrever antes de responder

Isso dá uma métrica direta para o trabalho: **taxa de vazamento** =
`vazou_detectado = true` dividido pelo total de perguntas auditadas:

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

**Limitações a mencionar no relatório**: o auditor é o mesmo tipo de
modelo (`gpt-4o-mini`) que o tutor, então herda as mesmas limitações de um
LLM e pode errar o julgamento em casos ambíguos (falso positivo/negativo).
Para maior rigor, seria possível: (a) usar um modelo diferente/maior só para
auditoria, (b) fazer avaliação humana de uma amostra das conversas marcadas
como "vazou = false" para medir a taxa real de falso negativo, ou (c) rodar a
auditoria duas vezes e só aceitar quando concordam.

## 9. Segurança

- Senhas do professor são armazenadas com hash `bcrypt` (nunca em texto puro).
- Alunos entram só com RA + equipe: é identificação, não autenticação forte.
- Sessão guardada no Postgres, em cookie `httpOnly` e `sameSite=lax`, com ID
  regenerado no login (evita fixação de sessão). Em produção
  (`NODE_ENV=production`) o cookie exige HTTPS.
- Rotas que alteram dados só aceitam requisições vindas das origens de
  `APP_ORIGIN` (proteção contra CSRF).
- Limite de tentativas de login (30 a cada 15 min) e de perguntas ao tutor
  (10 por minuto por usuário).
- Perfil e equipe do usuário são sempre lidos do banco, nunca do navegador.
- Os dados financeiros dos estudos têm só validação estrutural no servidor
  (objeto JSON, etapa e status válidos); os valores em si não são checados.
