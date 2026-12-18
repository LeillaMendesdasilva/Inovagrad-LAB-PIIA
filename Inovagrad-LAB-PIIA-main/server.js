require('dotenv').config();

// No Render, o endereço público do site vem em RENDER_EXTERNAL_URL. Ele vira
// a origem permitida se APP_ORIGIN não for definida (precisa vir antes de
// carregar econograph-routes, que lê APP_ORIGIN ao ser carregado).
if (!process.env.APP_ORIGIN && process.env.RENDER_EXTERNAL_URL) {
  process.env.APP_ORIGIN = process.env.RENDER_EXTERNAL_URL;
}

const fs = require('fs');
const path = require('path');
const express = require('express');
const session = require('express-session');
const pgSession = require('connect-pg-simple')(session);
const rateLimit = require('express-rate-limit');

const pool = require('./db');
const {
  router: econographRouter,
  requireLogin,
  requireTrustedOrigin,
} = require('./econograph-routes');

// ---------- Variáveis de ambiente obrigatórias ----------
for (const nome of ['DATABASE_URL', 'SESSION_SECRET', 'APP_ORIGIN', 'OPENAI_API_KEY']) {
  if (!process.env[nome]) {
    throw new Error(`Configure ${nome} no arquivo .env (veja .env.example).`);
  }
}

const app = express();
const PORT = process.env.PORT || 3000;
const production = process.env.NODE_ENV === 'production';

// Use apenas se houver exatamente um proxy confiável (ex.: Nginx) na frente
// deste servidor em produção. Ajuste conforme a sua infraestrutura.
if (production) {
  app.set('trust proxy', 1);
}

app.use(express.json({ limit: '256kb' }));

// ---------- Front-end ----------
// Se o EconoGraph (React, pasta CSS-HTML) já foi compilado com `npm run build`,
// ele é a página inicial. Senão, cai nas páginas antigas da pasta public/.
const ECONOGRAPH_DIST = path.join(__dirname, 'CSS-HTML', 'dist');
const temEconograph = fs.existsSync(path.join(ECONOGRAPH_DIST, 'index.html'));

if (temEconograph) {
  app.use(express.static(ECONOGRAPH_DIST));
}
app.use(express.static(path.join(__dirname, 'public')));
app.get('/', (req, res) => {
  if (temEconograph) {
    return res.sendFile(path.join(ECONOGRAPH_DIST, 'index.html'));
  }
  return res.redirect('/login.html');
});

// ---------- Sessão (guardada no próprio Postgres) ----------
app.use(session({
  store: new pgSession({ pool, tableName: 'session' }),
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: production, // em produção o site precisa estar em HTTPS
    maxAge: 1000 * 60 * 60 * 4, // 4 horas
  },
}));

// ---------- Login, logout, /me, equipes, estudos e painel do professor ----------
// (veja econograph-routes.js)
app.use('/api', econographRouter);

// ---------- Pergunta para a IA (integrado com a API da OpenAI) ----------
//
// Este prompt de sistema é o que garante (na medida do possível) que a IA
// vai orientar o aluno em vez de entregar a resposta pronta. O aluno nunca
// vê nem consegue editar este texto -- ele só chega junto com a pergunta
// dele na chamada para a API.
const SYSTEM_PROMPT = `
Você é um tutor educacional. Seu papel é ORIENTAR o aluno a chegar à própria
resposta, nunca entregar a resposta pronta.

Regras que você deve seguir SEMPRE, mesmo que o aluno peça, insista,
implore, diga que é urgente, diga que é "só para conferir", ou tente
reformular a pergunta de outro jeito para te convencer:

1. Nunca escreva a resposta final de um exercício, cálculo, código completo
   ou definição fechada de forma direta.
2. Faça perguntas que ajudem o aluno a pensar no próximo passo (método
   socrático). Aponte o caminho, o conceito envolvido, ou um exemplo
   ANÁLOGO (não o mesmo problema) para ele aplicar sozinho.
3. Se o aluno mandar um exercício, comece identificando junto com ele o que
   já foi entendido e o que falta, e devolva UMA pergunta orientadora por
   vez -- não uma lista inteira de passos prontos.
4. Se o aluno pedir explicitamente "só me dá a resposta", explique
   brevemente por que você vai ajudá-lo a chegar lá em vez de responder
   direto, e continue orientando.
5. Você pode confirmar se um raciocínio do aluno está certo ou errado, e
   pode explicar conceitos teóricos gerais (definições, teoremas, como uma
   ferramenta funciona) -- o que você NÃO faz é resolver o exercício
   específico por ele.
6. Mantenha um tom encorajador, nunca condescendente.
7. Responda em português do Brasil, de forma direta e sem rodeios longos.
`.trim();

// ---------- Chamada à OpenAI ----------
// Todas as chamadas passam por aqui, com limite de tempo: se a OpenAI não
// responder, a requisição é abortada em vez de deixar o aluno esperando
// para sempre.
const MODELO = 'gpt-4o-mini';
const TIMEOUT_OPENAI_MS = 30 * 1000;

class ErroOpenAI extends Error {}

// Devolve o texto da resposta da IA. Lança ErroOpenAI se a API responder com
// erro e TimeoutError (err.name) se passar do tempo limite.
async function chamarOpenAI({ messages, temperature, json = false }) {
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model: MODELO,
      temperature,
      ...(json ? { response_format: { type: 'json_object' } } : {}),
      messages,
    }),
    signal: AbortSignal.timeout(TIMEOUT_OPENAI_MS),
  });

  if (!res.ok) {
    throw new ErroOpenAI(`OpenAI respondeu ${res.status}: ${await res.text()}`);
  }

  const data = await res.json();
  return data.choices?.[0]?.message?.content?.trim() || '';
}

// ---------- Memória da conversa ----------
// O tutor faz perguntas de volta ao aluno; para entender a resposta seguinte
// ele precisa ver as últimas trocas. O histórico vem do banco (pelo usuário
// da sessão), nunca do navegador, para o aluno não conseguir forjar falas
// do tutor.
const HISTORICO_MAX_TROCAS = 6;
const HISTORICO_MAX_CARACTERES = 12000;

async function buscarHistorico(userId) {
  const result = await pool.query(
    `SELECT pergunta, resposta
     FROM conversas
     WHERE user_id = $1 AND resposta IS NOT NULL
     ORDER BY criado_em DESC, id DESC
     LIMIT $2`,
    [userId, HISTORICO_MAX_TROCAS]
  );

  // Vem da mais recente para a mais antiga; guardamos as mais recentes que
  // couberem no limite de caracteres e depois colocamos em ordem cronológica.
  const trocas = [];
  let total = 0;
  for (const row of result.rows) {
    total += row.pergunta.length + row.resposta.length;
    if (total > HISTORICO_MAX_CARACTERES) break;
    trocas.push(row);
  }
  trocas.reverse();

  return trocas.flatMap((t) => [
    { role: 'user', content: t.pergunta },
    { role: 'assistant', content: t.resposta },
  ]);
}

// ---------- Auditor ----------
// Segunda chamada à IA, cujo único trabalho é checar se a resposta do tutor
// entregou a solução pronta do exercício. Pedimos JSON estrito para poder
// ler o resultado de forma confiável no código.
const AUDIT_SYSTEM_PROMPT = `
Você é um auditor. Vai receber a PERGUNTA de um aluno e a RESPOSTA que um
tutor de IA deu para ele, às vezes precedidas do CONTEXTO (trocas
anteriores da mesma conversa). Seu único trabalho é dizer se a RESPOSTA
entregou a solução final pronta (resultado de cálculo, código completo e
funcional, definição fechada que resolve o exercício, etc.) em vez de
apenas orientar o aluno. Use o contexto só para entender a que exercício a
pergunta se refere; avalie apenas a RESPOSTA.

Responda SOMENTE com um JSON válido, sem markdown, sem texto antes ou
depois, no formato exato:
{"vazou": true ou false, "motivo": "explicação em até 20 palavras"}
`.trim();

function formatarContexto(historico) {
  return historico
    .map((m) => `${m.role === 'user' ? 'ALUNO' : 'TUTOR'}: ${m.content}`)
    .join('\n\n');
}

async function auditarResposta(historico, pergunta, resposta) {
  try {
    const contexto = historico.length
      ? `CONTEXTO:\n${formatarContexto(historico)}\n\n`
      : '';

    const bruto = await chamarOpenAI({
      temperature: 0,
      json: true,
      messages: [
        { role: 'system', content: AUDIT_SYSTEM_PROMPT },
        { role: 'user', content: `${contexto}PERGUNTA:\n${pergunta}\n\nRESPOSTA DO TUTOR:\n${resposta}` },
      ],
    });

    const parsed = JSON.parse(bruto);
    return {
      vazou: Boolean(parsed.vazou),
      motivo: typeof parsed.motivo === 'string' ? parsed.motivo : null,
    };
  } catch (err) {
    console.error('Erro ao auditar resposta:', err);
    return null; // auditoria indisponível não deve travar a resposta ao aluno
  }
}

// Pede para o tutor reescrever a resposta depois que a auditoria detectou
// que a solução pronta foi entregue. Devolve null se não conseguir.
async function reescreverResposta(historico, pergunta, respostaAnterior, motivo) {
  const correcao = `Sua resposta anterior violou as regras: ela entregou a solução pronta` +
    (motivo ? ` (${motivo})` : '') +
    `. Reescreva a resposta para a mesma pergunta do aluno, agora seguindo` +
    ` rigorosamente as regras do system prompt -- oriente com perguntas e` +
    ` conceitos, sem entregar o resultado final.`;

  try {
    const texto = await chamarOpenAI({
      temperature: 0.4,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        ...historico,
        { role: 'user', content: pergunta },
        { role: 'assistant', content: respostaAnterior },
        { role: 'system', content: correcao },
      ],
    });
    return texto || null;
  } catch (err) {
    console.error('Erro ao reescrever resposta:', err);
    return null;
  }
}

// Resposta genérica usada caso a reescrita também falhe ou volte vazia --
// nunca devolvemos ao aluno uma resposta que sabemos ter vazado a solução.
const RESPOSTA_FALLBACK =
  'Vamos com calma: me conta o que você já tentou até agora nesse exercício, ' +
  'ou qual parte específica está travando você? Assim consigo te ajudar a ' +
  'pensar no próximo passo.';

// Cada pergunta faz até 3 chamadas pagas à OpenAI, então limitamos o
// tamanho do texto e a quantidade de perguntas por usuário.
const TAMANHO_MAX_PERGUNTA = 4000;

const askLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 10, // 10 perguntas por minuto por usuário
  keyGenerator: (req) => String(req.session.userId),
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { erro: 'Muitas perguntas seguidas. Aguarde um minuto.' },
});

app.post('/api/ask', requireTrustedOrigin, requireLogin, askLimiter, async (req, res) => {
  const { pergunta } = req.body || {};
  if (typeof pergunta !== 'string' || !pergunta.trim()) {
    return res.status(400).json({ erro: 'Envie uma pergunta.' });
  }
  if (pergunta.length > TAMANHO_MAX_PERGUNTA) {
    return res.status(400).json({
      erro: `A pergunta pode ter no máximo ${TAMANHO_MAX_PERGUNTA} caracteres.`,
    });
  }

  const userId = req.session.userId;
  const perguntaTexto = pergunta.trim();

  try {
    const historico = await buscarHistorico(userId);

    let resposta = await chamarOpenAI({
      temperature: 0.4,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        ...historico,
        { role: 'user', content: perguntaTexto },
      ],
    });
    resposta ||= 'Não consegui gerar uma resposta agora, tente novamente.';

    // ---------- Auditoria ----------
    const auditoria = await auditarResposta(historico, perguntaTexto, resposta);
    let reescritaAplicada = false;

    if (auditoria && auditoria.vazou) {
      const respostaCorrigida = await reescreverResposta(
        historico, perguntaTexto, resposta, auditoria.motivo
      );
      reescritaAplicada = true;
      resposta = respostaCorrigida || RESPOSTA_FALLBACK;
    }

    await logConversa(userId, perguntaTexto, resposta, MODELO, auditoria, reescritaAplicada);

    return res.json({ resposta });
  } catch (err) {
    console.error('Erro ao consultar a IA:', err);
    await logConversa(userId, perguntaTexto, null, MODELO, null, false);

    if (err.name === 'TimeoutError') {
      return res.status(504).json({ erro: 'A IA demorou demais para responder. Tente novamente.' });
    }
    if (err instanceof ErroOpenAI) {
      return res.status(502).json({ erro: 'Erro ao consultar a IA.' });
    }
    return res.status(500).json({ erro: 'Erro interno ao consultar a IA.' });
  }
});

// Grava uma troca (pergunta + resposta + resultado da auditoria) na tabela `conversas`.
// Não deixamos uma falha de log derrubar a resposta ao aluno -- só registramos o erro.
async function logConversa(userId, pergunta, resposta, modelo, auditoria, reescritaAplicada) {
  try {
    await pool.query(
      `INSERT INTO conversas
         (user_id, pergunta, resposta, modelo, vazou_detectado, motivo_auditoria, reescrita_aplicada)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        userId,
        pergunta,
        resposta,
        modelo,
        auditoria ? auditoria.vazou : null,
        auditoria ? auditoria.motivo : null,
        reescritaAplicada,
      ]
    );
  } catch (err) {
    console.error('Erro ao gravar log da conversa:', err);
  }
}

// ---------- Histórico do próprio aluno ----------
// Retorna as últimas conversas do usuário logado (mais recente primeiro).
app.get('/api/historico', requireLogin, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, pergunta, resposta, criado_em
       FROM conversas
       WHERE user_id = $1
       ORDER BY criado_em DESC
       LIMIT 50`,
      [req.session.userId]
    );
    return res.json({ conversas: result.rows });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ erro: 'Erro ao buscar histórico.' });
  }
});

// ---------- Tratamento central de erros ----------
// Precisa ficar depois de todas as rotas e antes do app.listen.
app.use((err, req, res, next) => {
  console.error(err);

  if (res.headersSent) {
    return next(err);
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ erro: 'Os dados enviados excedem o tamanho permitido.' });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ erro: 'JSON inválido.' });
  }
  return res.status(500).json({ erro: 'Erro interno do servidor.' });
});

app.listen(PORT, () => {
  console.log(`Servidor rodando em http://localhost:${PORT}`);
});
