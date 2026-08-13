# IA do Genilso

Front-end (HTML + CSS + JS) e back-end (Node.js + Express + PostgreSQL) para o projeto de
iniciação científica.

## Estrutura

```
genilso-ia/
├── server.js              # servidor Express (rotas de API)
├── db.js                  # conexão com o PostgreSQL
├── schema.sql             # script SQL para criar as tabelas
├── package.json
├── .env.example            # copie para .env e preencha
└── public/
    ├── login.html
    ├── login.js
    ├── register.html
    ├── register.js
    ├── chat.html
    ├── ia_do_genilso.js    # lógica do chat
    └── ia_do_genilso.css   # estilo compartilhado
```

## 1. Pré-requisitos

- Node.js 18+
- PostgreSQL instalado e rodando

## 2. Criar o banco de dados

```bash
createdb ia_genilso
psql -U seu_usuario -d ia_genilso -f schema.sql
```

Isso cria três tabelas:
- `users` — guarda `login` e `senha_hash` (a senha nunca é salva em texto puro,
  usamos `bcrypt` para gerar o hash).
- `session` — usada pelo `connect-pg-simple` para manter o usuário logado.
- `conversas` — log de cada pergunta do aluno e a resposta da IA (veja seção 7).

> Se você já tinha criado o banco antes (sem a tabela `conversas`), pode
> rodar o `schema.sql` de novo sem medo: todos os `CREATE TABLE` usam
> `IF NOT EXISTS`, então só a tabela nova será criada, nada é apagado.

## 3. Configurar variáveis de ambiente

```bash
cp .env.example .env
```

Edite o `.env` com a string de conexão do seu banco e uma `SESSION_SECRET` própria:

```
DATABASE_URL=postgres://usuario:senha@localhost:5432/ia_genilso
SESSION_SECRET=uma_string_bem_grande_e_aleatoria
PORT=3000
```

## 4. Instalar dependências e rodar

```bash
npm install
npm start
```

O servidor sobe em `http://localhost:3000`. Abra essa URL no navegador — ela já
serve `login.html` como página inicial (por causa do `express.static`, se quiser
acessar diretamente use `http://localhost:3000/login.html`).

## 5. Fluxo da aplicação

1. **Cadastro** (`register.html`): cria um usuário novo. Login precisa ter 3+
   caracteres e não pode repetir; senha precisa ter 6+ caracteres.
2. **Login** (`login.html`): confere login/senha contra o hash salvo no banco.
   Se der certo, cria uma sessão (guardada no Postgres) e redireciona para o chat.
3. **Chat** (`chat.html`): confere se existe uma sessão válida (`GET /api/me`);
   se não houver, manda de volta pro login. Cada pergunta enviada chama
   `POST /api/ask`.
4. **Logout**: chama `POST /api/logout`, destrói a sessão e volta para o login.

## 6. Integração com a IA (API da OpenAI)

O endpoint `/api/ask` em `server.js` já chama a API da OpenAI (modelo
`gpt-4o-mini`). Para funcionar:

1. Crie uma chave em https://platform.openai.com/api-keys
2. Coloque em `OPENAI_API_KEY` no seu `.env`
3. Pronto -- `npm start` já vai usar a IA de verdade

### Como o sistema evita que a IA "entregue a resposta"

O controle principal é o **prompt de sistema** (constante `SYSTEM_PROMPT` em
`server.js`), enviado junto com toda pergunta do aluno, mas nunca exposto ou
editável no front-end. Ele instrui o modelo a atuar como tutor socrático:
fazer perguntas que guiam o raciocínio, dar conceitos e exemplos análogos, mas
nunca entregar a resposta final pronta -- mesmo se o aluno insistir.

Pontos importantes para o relatório/artigo:

- **Isso não é uma garantia absoluta.** Modelos de linguagem podem ser
  induzidos a ignorar instruções do sistema através de "jailbreaks" (pedidos
  bem elaborados, roleplay, etc.). O prompt reduz bastante a chance disso,
  mas não elimina 100%.
- **Camadas extras** que valem considerar caso o rigor seja importante para a
  pesquisa:
  - Rodar uma segunda chamada à IA só para *auditar* a resposta antes de
    devolver ao aluno (ex.: "esta resposta contém a solução pronta de um
    exercício? responda só sim/não"), e bloquear/reescrever se detectar.
  - Restringir `temperature` (já está em 0.4, mais baixo = mais previsível
    e obediente às instruções).
  - Logar as conversas (tabela no Postgres) para permitir auditoria/análise
    posterior no seu trabalho -- ótimo para medir a taxa de "vazamento de
    resposta" empiricamente.
  - Usar a *Moderation API* da OpenAI para bloquear conteúdo impróprio.

Se você quiser, posso implementar a camada de auditoria (dupla checagem) ou
o log de conversas no banco -- ambos são bem diretos de adicionar.

## 7. Log de conversas

Toda pergunta e resposta passa a ser gravada na tabela `conversas`
(`user_id`, `pergunta`, `resposta`, `modelo`, `criado_em`). Isso acontece
dentro do próprio `/api/ask`, então não precisa de nada extra no front-end.

Também foi criado o endpoint `GET /api/historico`, que devolve as últimas 50
conversas do usuário logado -- útil se você quiser montar uma tela de
histórico no front-end mais pra frente.

Pra sua análise de IC, algumas consultas SQL que podem ser úteis:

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

**Sobre privacidade/LGPD**: como você está guardando o conteúdo das
perguntas dos alunos vinculado ao usuário, vale mencionar no seu trabalho
que isso é dado pessoal e, dependendo do contexto (uso em escola/universidade
de verdade), pode ser necessário consentimento explícito e uma política de
retenção/exclusão desses dados.

## 8. Camada de auditoria (dupla checagem)

Depois que o tutor responde, uma **segunda chamada à IA** (função
`auditarResposta` em `server.js`) recebe a pergunta e a resposta e devolve
um JSON `{"vazou": true/false, "motivo": "..."}` dizendo se a resposta
entregou a solução pronta.

- Se `vazou = false` → a resposta do tutor é devolvida normalmente ao aluno.
- Se `vazou = true` → o servidor chama `reescreverResposta`, que pede pro
  próprio tutor reescrever a resposta anterior respeitando as regras, e é
  essa versão reescrita que vai para o aluno.
- Se a reescrita falhar por algum motivo, o aluno recebe uma resposta de
  fallback genérica (`RESPOSTA_FALLBACK`) em vez de qualquer coisa que
  possa ter vazado.
- Se a própria chamada de auditoria falhar (ex.: instabilidade da API), o
  sistema não bloqueia o aluno -- ele recebe a resposta original e o campo
  `vazou_detectado` fica `NULL` no banco (auditoria indisponível, não
  "auditoria aprovou").

Cada linha da tabela `conversas` agora também guarda:
- `vazou_detectado` -- resultado da auditoria na 1ª resposta
- `motivo_auditoria` -- justificativa curta dada pelo auditor
- `reescrita_aplicada` -- se precisou reescrever antes de responder

Isso te dá uma métrica direta pro seu trabalho: **taxa de vazamento** =
`vazou_detectado = true` dividido pelo total de perguntas. Query pronta:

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

**Limitações a mencionar no seu relatório**: o auditor é o mesmo tipo de
modelo (`gpt-4o-mini`) que o tutor, então herda as mesmas limitações de um
LLM -- pode errar o julgamento em casos ambíguos (falso positivo/negativo).
Para maior rigor, seria possível: (a) usar um modelo diferente/maior só para
auditoria, (b) fazer avaliação humana de uma amostra das conversas
marcadas como "vazou = false" para medir a taxa real de falso negativo, ou
(c) rodar a auditoria duas vezes e só aceitar quando concordam.

## 7. Observações de segurança para o relatório do TCC/artigo

- Senhas são armazenadas com hash `bcrypt` (nunca em texto puro).
- A sessão fica em cookie `httpOnly`, o que dificulta acesso via JavaScript
  malicioso (mitiga XSS roubando cookie de sessão).
- Para produção real, também seria recomendado: HTTPS (`cookie.secure = true`),
  limite de tentativas de login (rate limiting), e validação/sanitização mais
  robusta de entrada.
