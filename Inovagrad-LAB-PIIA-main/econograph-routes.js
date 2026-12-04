// Rotas de autenticação (aluno por RA + equipe, professor por login + senha)
// e de estudos do EconoGraph. Montado em /api pelo server.js.
//
// Atenção: RA + equipe é IDENTIFICAÇÃO, não autenticação forte. Qualquer
// pessoa que conheça o RA e a equipe de um aluno consegue entrar como ele.

const express = require('express');
const bcrypt = require('bcrypt');
const rateLimit = require('express-rate-limit');

const pool = require('./db');

const router = express.Router();

// RA: a letra "a" seguida de exatamente 7 números (ex.: a1234567).
// A mesma regra está no CHECK users_ra_formato_check do schema.sql.
const RA_REGEX = /^a\d{7}$/;

function normalizarRa(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function raValido(ra) {
  return RA_REGEX.test(ra);
}

function asyncRoute(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

function texto(value, max = 160) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function usuarioPublico(usuario) {
  return {
    id: usuario.id,
    login: usuario.login,
    ra: usuario.ra,
    perfil: usuario.perfil,
    equipeId: usuario.equipe_id,
    equipe: usuario.equipe ?? null,
  };
}

// Consulta perfil e equipe no banco a cada requisição -- nunca confia
// no que o navegador manda.
const requireLogin = asyncRoute(async (req, res, next) => {
  if (!req.session.userId) {
    return res.status(401).json({ erro: 'Você precisa estar logado.' });
  }

  const result = await pool.query(
    `SELECT u.id, u.login, u.ra, u.perfil, u.equipe_id, e.nome AS equipe
     FROM users u
     LEFT JOIN equipes e ON e.id = u.equipe_id
     WHERE u.id = $1`,
    [req.session.userId]
  );

  const usuario = result.rows[0];
  if (!usuario) {
    return res.status(401).json({ erro: 'Sessão inválida. Entre novamente.' });
  }

  req.usuario = usuario;
  next();
});

function requireAluno(req, res, next) {
  if (req.usuario.perfil !== 'aluno' || !req.usuario.equipe_id) {
    return res.status(403).json({
      erro: 'Somente alunos vinculados a uma equipe podem editar.',
    });
  }
  next();
}

function requireProfessor(req, res, next) {
  if (req.usuario.perfil !== 'professor') {
    return res.status(403).json({ erro: 'Acesso exclusivo do professor.' });
  }
  next();
}

// Proteção contra CSRF em rotas que alteram dados: o navegador sempre envia
// o cabeçalho Origin em POST/PUT, e ele precisa ser uma das origens listadas
// em APP_ORIGIN (separadas por vírgula, sem barra final).
const ORIGENS_PERMITIDAS = (process.env.APP_ORIGIN || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

function requireTrustedOrigin(req, res, next) {
  const origin = req.get('origin');
  if (!origin || !ORIGENS_PERMITIDAS.includes(origin)) {
    return res.status(403).json({ erro: 'Origem da requisição não permitida.' });
  }
  next();
}

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { erro: 'Muitas tentativas. Aguarde alguns minutos.' },
});

function iniciarSessao(req, usuario) {
  return new Promise((resolve, reject) => {
    // Gera um novo ID de sessão no login (evita fixação de sessão).
    req.session.regenerate((err) => {
      if (err) return reject(err);
      req.session.userId = usuario.id;
      req.session.login = usuario.login;
      req.session.save((saveError) => (saveError ? reject(saveError) : resolve()));
    });
  });
}

// ---------- Equipes (pública, usada no formulário de login) ----------
router.get(
  '/equipes',
  asyncRoute(async (req, res) => {
    const result = await pool.query('SELECT nome FROM equipes ORDER BY nome');
    return res.json({ equipes: result.rows.map((r) => r.nome) });
  })
);

// ---------- Cadastro ----------
// Alunos e professor são cadastrados pelo responsável com
// `node cadastrar-usuario.js`. Não há cadastro público.
router.post('/register', (req, res) => {
  return res.status(403).json({
    erro: 'O cadastro é realizado pelo responsável pela turma.',
  });
});

// ---------- Login ----------
// Aluno:     { "ra": "a1234567", "equipe": "1" }
// Professor: { "login": "professor", "senha": "..." }
router.post(
  '/login',
  requireTrustedOrigin,
  loginLimiter,
  asyncRoute(async (req, res) => {
    const body = req.body || {};
    let usuario;

    if (typeof body.ra === 'string') {
      const ra = normalizarRa(body.ra);
      const equipe = texto(body.equipe, 30);

      if (!raValido(ra)) {
        return res.status(400).json({
          erro: 'RA inválido. Use a letra "a" seguida de 7 números (ex.: a1234567).',
        });
      }
      if (!equipe) {
        return res.status(400).json({ erro: 'Selecione a sua equipe.' });
      }

      const result = await pool.query(
        `SELECT u.id, u.login, u.ra, u.perfil, u.equipe_id, e.nome AS equipe
         FROM users u
         JOIN equipes e ON e.id = u.equipe_id
         WHERE u.ra = $1 AND e.nome = $2 AND u.perfil = 'aluno'`,
        [ra, equipe]
      );
      usuario = result.rows[0];
    } else {
      const login = texto(body.login, 50);
      const senha = body.senha;

      if (
        !login ||
        typeof senha !== 'string' ||
        !senha ||
        Buffer.byteLength(senha, 'utf8') > 72 // limite do bcrypt
      ) {
        return res.status(400).json({ erro: 'Informe login e senha válidos.' });
      }

      const result = await pool.query(
        `SELECT id, login, ra, perfil, equipe_id, senha_hash
         FROM users
         WHERE login = $1 AND perfil = 'professor'`,
        [login]
      );
      const professor = result.rows[0];

      if (professor?.senha_hash && (await bcrypt.compare(senha, professor.senha_hash))) {
        usuario = professor;
      }
    }

    if (!usuario) {
      return res.status(401).json({ erro: 'Dados de acesso inválidos.' });
    }

    await iniciarSessao(req, usuario);

    return res.json({
      mensagem: 'Login realizado com sucesso.',
      usuario: usuarioPublico(usuario),
    });
  })
);

// ---------- Quem está logado ----------
router.get('/me', requireLogin, (req, res) => {
  res.set('Cache-Control', 'no-store');
  return res.json({ usuario: usuarioPublico(req.usuario) });
});

// ---------- Logout ----------
router.post('/logout', requireTrustedOrigin, (req, res, next) => {
  req.session.destroy((err) => {
    if (err) return next(err);
    res.clearCookie('connect.sid', {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
    });
    return res.json({ mensagem: 'Sessão encerrada.' });
  });
});

// ---------- Estudos ----------
// Aluno vê só os estudos da própria equipe; professor vê todos.
router.get(
  '/estudos',
  requireLogin,
  asyncRoute(async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const professor = req.usuario.perfil === 'professor';

    const result = await pool.query(
      `SELECT s.*, e.nome AS equipe, u.login AS atualizado_por_login
       FROM estudos s
       JOIN equipes e ON e.id = s.equipe_id
       JOIN users u ON u.id = s.atualizado_por
       WHERE ($1::boolean OR s.equipe_id = $2::integer)
       ORDER BY s.atualizado_em DESC`,
      [professor, req.usuario.equipe_id]
    );

    return res.json({ estudos: result.rows });
  })
);

function estudoId(req, res, next) {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) {
    return res.status(400).json({ erro: 'Identificador inválido.' });
  }
  req.estudoId = id;
  next();
}

router.get(
  '/estudos/:id',
  requireLogin,
  estudoId,
  asyncRoute(async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const professor = req.usuario.perfil === 'professor';

    const result = await pool.query(
      `SELECT s.*, e.nome AS equipe
       FROM estudos s
       JOIN equipes e ON e.id = s.equipe_id
       WHERE s.id = $1 AND ($2::boolean OR s.equipe_id = $3::integer)`,
      [req.estudoId, professor, req.usuario.equipe_id]
    );

    if (!result.rows[0]) {
      return res.status(404).json({ erro: 'Estudo não encontrado.' });
    }
    return res.json({ estudo: result.rows[0] });
  })
);

// Validação estrutural. Os campos financeiros dentro de `dados` devem ser
// validados conforme as regras econômicas do projeto.
function validarEstudo(body) {
  const titulo = texto(body?.titulo, 160);
  const dados = body?.dados;
  const etapa = body?.etapa ?? 0;
  const status = body?.status ?? 'rascunho';

  if (!titulo) return { erro: 'Informe o título do estudo.' };
  if (!dados || typeof dados !== 'object' || Array.isArray(dados)) {
    return { erro: 'Os dados devem ser um objeto JSON.' };
  }
  if (!Number.isInteger(etapa) || etapa < 0 || etapa > 4) {
    return { erro: 'Etapa inválida.' };
  }
  if (!['rascunho', 'concluido'].includes(status)) {
    return { erro: 'Status inválido.' };
  }

  return { titulo, dados, etapa, status };
}

router.post(
  '/estudos',
  requireTrustedOrigin,
  requireLogin,
  requireAluno,
  asyncRoute(async (req, res) => {
    const input = validarEstudo(req.body);
    if (input.erro) return res.status(400).json(input);

    const result = await pool.query(
      `INSERT INTO estudos (equipe_id, criado_por, atualizado_por, titulo, dados, etapa, status)
       VALUES ($1, $2, $2, $3, $4::jsonb, $5, $6)
       RETURNING *`,
      [
        req.usuario.equipe_id,
        req.usuario.id,
        input.titulo,
        JSON.stringify(input.dados),
        input.etapa,
        input.status,
      ]
    );

    return res.status(201).json({ estudo: result.rows[0] });
  })
);

// `versao` evita que uma edição simultânea sobrescreva em silêncio o
// trabalho de outro integrante da equipe (responde 409 nesse caso).
router.put(
  '/estudos/:id',
  requireTrustedOrigin,
  requireLogin,
  requireAluno,
  estudoId,
  asyncRoute(async (req, res) => {
    const input = validarEstudo(req.body);
    const versao = req.body?.versao;

    if (input.erro) return res.status(400).json(input);
    if (!Number.isInteger(versao) || versao < 1) {
      return res.status(400).json({ erro: 'Informe a versão atual do estudo.' });
    }

    const result = await pool.query(
      `UPDATE estudos
       SET titulo = $1, dados = $2::jsonb, etapa = $3, status = $4,
           atualizado_por = $5, atualizado_em = NOW(), versao = versao + 1
       WHERE id = $6 AND equipe_id = $7 AND versao = $8
       RETURNING *`,
      [
        input.titulo,
        JSON.stringify(input.dados),
        input.etapa,
        input.status,
        req.usuario.id,
        req.estudoId,
        req.usuario.equipe_id,
        versao,
      ]
    );

    if (!result.rows[0]) {
      const existe = await pool.query(
        'SELECT id FROM estudos WHERE id = $1 AND equipe_id = $2',
        [req.estudoId, req.usuario.equipe_id]
      );
      if (!existe.rows[0]) {
        return res.status(404).json({ erro: 'Estudo não encontrado.' });
      }
      return res.status(409).json({
        erro: 'Outro integrante atualizou este estudo. Recarregue os dados antes de salvar novamente.',
      });
    }

    return res.json({ estudo: result.rows[0] });
  })
);

// ---------- Painel do professor (inclui equipes sem estudos) ----------
router.get(
  '/professor/equipes',
  requireLogin,
  requireProfessor,
  asyncRoute(async (req, res) => {
    res.set('Cache-Control', 'no-store');

    const result = await pool.query(
      `SELECT
         e.id,
         e.nome,
         (SELECT COUNT(*)::integer FROM users u
          WHERE u.equipe_id = e.id AND u.perfil = 'aluno') AS alunos,
         COUNT(s.id)::integer AS estudos,
         COUNT(s.id) FILTER (WHERE s.status = 'concluido')::integer AS concluidos,
         MAX(s.atualizado_em) AS ultima_atividade
       FROM equipes e
       LEFT JOIN estudos s ON s.equipe_id = e.id
       GROUP BY e.id, e.nome
       ORDER BY e.nome`
    );

    return res.json({ equipes: result.rows });
  })
);

module.exports = {
  router,
  requireLogin,
  requireTrustedOrigin,
  normalizarRa,
  raValido,
};
