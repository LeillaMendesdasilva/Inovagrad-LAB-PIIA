require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');
const session = require('express-session');
const pgSession = require('connect-pg-simple')(session);

const pool = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

// Front-end (Vite, ex.: http://localhost:5173) roda em porta/origem
// diferente do back-end -- CORS_ORIGIN no .env deve apontar pra ela.
// credentials: true é necessário para o cookie de sessão funcionar entre
// front e back em portas diferentes.
app.use(cors({
  origin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  credentials: true,
}));

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// A raiz do site ("/") redireciona direto para a tela de login.
app.get('/', (req, res) => {
  res.redirect('/login.html');
});

// ---------- Sessão (guardada no próprio Postgres) ----------
app.use(session({
  store: new pgSession({ pool, tableName: 'session' }),
  secret: process.env.SESSION_SECRET || 'troque_essa_chave_no_env',
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    maxAge: 1000 * 60 * 60 * 4, // 4 horas
    // secure: true, // habilite quando servir por HTTPS em produção
  },
}));

// ---------- Middleware de autenticação ----------
function requireLogin(req, res, next) {
  if (!req.session.userId) {
    return res.status(401).json({ erro: 'Você precisa estar logado.' });
  }
  next();
}

// ---------- Registro ----------
app.post('/api/register', async (req, res) => {
  const { nomeCompleto, ra, email, cursoId, equipeId, termosAceitos } = req.body || {};

  if (!nomeCompleto || !ra || !email || !cursoId || !equipeId) {
    return res.status(400).json({ erro: 'Preencha todos os campos obrigatórios.' });
  }
  if (nomeCompleto.trim().length < 3) {
    return res.status(400).json({ erro: 'Informe o nome completo.' });
  }
  if (!/^\d+$/.test(String(ra).trim())) {
    return res.status(400).json({ erro: 'O RA deve conter apenas números.' });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return res.status(400).json({ erro: 'Informe um e-mail válido.' });
  }
  if (!termosAceitos) {
    return res.status(400).json({ erro: 'É preciso aceitar os Termos de Uso e a Política de Privacidade.' });
  }

  try {
    const result = await pool.query(
      `INSERT INTO users (nome_completo, ra, email, curso_id, equipe_id, termos_aceitos)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, nome_completo, ra`,
      [nomeCompleto.trim(), String(ra).trim(), email.trim().toLowerCase(), cursoId, equipeId, true]
    );
    return res.status(201).json({ mensagem: 'Conta criada com sucesso.', usuario: result.rows[0] });
  } catch (err) {
    if (err.code === '23505') { // violação de UNIQUE (RA ou e-mail duplicado)
      const campo = err.constraint && err.constraint.includes('email') ? 'e-mail' : 'RA';
      return res.status(409).json({ erro: `Esse ${campo} já está cadastrado.` });
    }
    if (err.code === '23503') { // violação de FOREIGN KEY (curso/equipe inexistente)
      return res.status(400).json({ erro: 'Curso ou equipe inválidos.' });
    }
    console.error(err);
    return res.status(500).json({ erro: 'Erro interno ao criar a conta.' });
  }
});

// ---------- Login (somente RA + equipe, sem senha) ----------
app.post('/api/login', async (req, res) => {
  const { ra, equipeId } = req.body || {};

  if (!ra || !equipeId) {
    return res.status(400).json({ erro: 'Informe seu RA e sua equipe.' });
  }

  try {
    const result = await pool.query(
      `SELECT id, nome_completo, ra, equipe_id
       FROM users
       WHERE ra = $1 AND equipe_id = $2`,
      [String(ra).trim(), equipeId]
    );
    const usuario = result.rows[0];

    if (!usuario) {
      return res.status(401).json({ erro: 'RA ou equipe inválidos.' });
    }

    req.session.userId = usuario.id;
    req.session.nomeCompleto = usuario.nome_completo;
    return res.json({
      mensagem: 'Login realizado com sucesso.',
      usuario: { nomeCompleto: usuario.nome_completo, ra: usuario.ra },
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ erro: 'Erro interno ao fazer login.' });
  }
});

// ---------- Listas para os dropdowns do formulário ----------
app.get('/api/cursos', async (req, res) => {
  try {
    const result = await pool.query('SELECT id, nome FROM cursos ORDER BY nome');
    return res.json({ cursos: result.rows });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ erro: 'Erro ao buscar cursos.' });
  }
});

app.get('/api/equipes', async (req, res) => {
  try {
    const result = await pool.query('SELECT id, nome FROM equipes ORDER BY nome');
    return res.json({ equipes: result.rows });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ erro: 'Erro ao buscar equipes.' });
  }
});

// ---------- Logout ----------
app.post('/api/logout', (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ erro: 'Erro ao encerrar a sessão.' });
    }
    res.clearCookie('connect.sid');
    return res.json({ mensagem: 'Logout realizado com sucesso.' });
  });
});

// ---------- Quem está logado (usado pela página de chat) ----------
app.get('/api/me', (req, res) => {
  if (!req.session.userId) {
    return res.status(401).json({ erro: 'Não autenticado.' });
  }
  return res.json({ nomeCompleto: req.session.nomeCompleto });
});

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

// ---------- Auditor ----------
// Segunda chamada à IA, cujo único trabalho é checar se a resposta do tutor
// entregou a solução pronta do exercício. Pedimos JSON estrito para poder
// ler o resultado de forma confiável no código.
const AUDIT_SYSTEM_PROMPT = `
Você é um auditor. Vai receber a PERGUNTA de um aluno e a RESPOSTA que um
tutor de IA deu para ele. Seu único trabalho é dizer se essa resposta
entregou a solução final pronta (resultado de cálculo, código completo e
funcional, definição fechada que resolve o exercício, etc.) em vez de
apenas orientar o aluno.

Responda SOMENTE com um JSON válido, sem markdown, sem texto antes ou
depois, no formato exato:
{"vazou": true ou false, "motivo": "explicação em até 20 palavras"}
`.trim();

async function auditarResposta(pergunta, resposta) {
  try {
    const auditRes = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: AUDIT_SYSTEM_PROMPT },
          { role: 'user', content: `PERGUNTA:\n${pergunta}\n\nRESPOSTA DO TUTOR:\n${resposta}` },
        ],
      }),
    });

    if (!auditRes.ok) {
      console.error('Erro da API da OpenAI (auditoria):', await auditRes.text());
      return null; // não bloqueia o fluxo se a auditoria falhar
    }

    const data = await auditRes.json();
    const bruto = data.choices?.[0]?.message?.content?.trim();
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
// que a solução pronta foi entregue.
async function reescreverResposta(pergunta, respostaAnterior, motivo) {
  const correcao = `Sua resposta anterior violou as regras: ela entregou a solução pronta` +
    (motivo ? ` (${motivo})` : '') +
    `. Reescreva a resposta para a mesma pergunta do aluno, agora seguindo` +
    ` rigorosamente as regras do system prompt -- oriente com perguntas e` +
    ` conceitos, sem entregar o resultado final.`;

  const openaiRes = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model: 'gpt-4o-mini',
      temperature: 0.4,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: pergunta },
        { role: 'assistant', content: respostaAnterior },
        { role: 'system', content: correcao },
      ],
    }),
  });

  if (!openaiRes.ok) {
    console.error('Erro da API da OpenAI (reescrita):', await openaiRes.text());
    return null;
  }

  const data = await openaiRes.json();
  return data.choices?.[0]?.message?.content?.trim() || null;
}

// Resposta genérica usada caso a reescrita também falhe ou volte vazia --
// nunca devolvemos ao aluno uma resposta que sabemos ter vazado a solução.
const RESPOSTA_FALLBACK =
  'Vamos com calma: me conta o que você já tentou até agora nesse exercício, ' +
  'ou qual parte específica está travando você? Assim consigo te ajudar a ' +
  'pensar no próximo passo.';

app.post('/api/ask', requireLogin, async (req, res) => {
  const { pergunta } = req.body || {};
  if (!pergunta || !pergunta.trim()) {
    return res.status(400).json({ erro: 'Envie uma pergunta.' });
  }

  const perguntaTexto = pergunta.trim();
  const modelo = 'gpt-4o-mini';

  try {
    const openaiRes = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: modelo,
        temperature: 0.4,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: perguntaTexto },
        ],
      }),
    });

    if (!openaiRes.ok) {
      const errBody = await openaiRes.text();
      console.error('Erro da API da OpenAI:', errBody);
      await logConversa(req.session.userId, perguntaTexto, null, modelo, null, false);
      return res.status(502).json({ erro: 'Erro ao consultar a IA.' });
    }

    const data = await openaiRes.json();
    let resposta = data.choices?.[0]?.message?.content?.trim()
      || 'Não consegui gerar uma resposta agora, tente novamente.';

    // ---------- Auditoria ----------
    const auditoria = await auditarResposta(perguntaTexto, resposta);
    let reescritaAplicada = false;

    if (auditoria && auditoria.vazou) {
      const respostaCorrigida = await reescreverResposta(perguntaTexto, resposta, auditoria.motivo);
      reescritaAplicada = true;
      resposta = respostaCorrigida || RESPOSTA_FALLBACK;
    }

    await logConversa(
      req.session.userId,
      perguntaTexto,
      resposta,
      modelo,
      auditoria,
      reescritaAplicada
    );

    return res.json({ resposta });
  } catch (err) {
    console.error(err);
    await logConversa(req.session.userId, perguntaTexto, null, modelo, null, false);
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

app.listen(PORT, () => {
  console.log(`Servidor rodando em http://localhost:${PORT}`);
});
