// Cadastro controlado de alunos e professor (o perfil nunca vem do navegador).
//
// Aluno:      node cadastrar-usuario.js aluno a1234567 1
// Professor:  defina PROFESSOR_INITIAL_PASSWORD no .env e rode
//             node cadastrar-usuario.js professor professor
//             depois apague PROFESSOR_INITIAL_PASSWORD do .env.

require('dotenv').config();

const bcrypt = require('bcrypt');
const pool = require('./db');

// Mesma regra do CHECK users_ra_formato_check (schema.sql):
// a letra "a" seguida de exatamente 7 números.
const RA_REGEX = /^a\d{7}$/;

async function main() {
  const [tipo, identificador, equipe] = process.argv.slice(2);

  if (tipo === 'aluno') {
    const ra = (identificador || '').trim().toLowerCase();

    if (!RA_REGEX.test(ra) || !equipe) {
      throw new Error(
        'Uso: node cadastrar-usuario.js aluno RA Equipe\n' +
        'O RA deve ser a letra "a" seguida de 7 números (ex.: a1234567).'
      );
    }

    const result = await pool.query(
      `INSERT INTO users (login, ra, perfil, equipe_id, senha_hash)
       SELECT $1, $1, 'aluno', e.id, NULL
       FROM equipes e
       WHERE e.nome = $2
       RETURNING id, ra, perfil, equipe_id`,
      [ra, equipe]
    );

    if (!result.rows[0]) {
      const equipes = await pool.query('SELECT nome FROM equipes ORDER BY nome');
      throw new Error(
        `Equipe "${equipe}" não encontrada. Equipes válidas: ` +
        equipes.rows.map((r) => r.nome).join(', ')
      );
    }

    console.log('Aluno cadastrado:', result.rows[0]);
    return;
  }

  if (tipo === 'professor') {
    const senha = process.env.PROFESSOR_INITIAL_PASSWORD;

    if (!identificador || identificador.length > 50) {
      throw new Error('Informe um login com até 50 caracteres.');
    }
    if (!senha || senha.length < 12 || Buffer.byteLength(senha, 'utf8') > 72) {
      throw new Error(
        'Defina PROFESSOR_INITIAL_PASSWORD com pelo menos 12 caracteres e no máximo 72 bytes.'
      );
    }

    const hash = await bcrypt.hash(senha, 12);
    const result = await pool.query(
      `INSERT INTO users (login, senha_hash, perfil)
       VALUES ($1, $2, 'professor')
       RETURNING id, login, perfil`,
      [identificador, hash]
    );

    console.log('Professor cadastrado:', result.rows[0]);
    return;
  }

  throw new Error('Tipo permitido: aluno ou professor.');
}

main()
  .catch((err) => {
    if (err.code === '23505') {
      console.error('Esse RA ou login já está cadastrado.');
    } else {
      console.error(err.message);
    }
    process.exitCode = 1;
  })
  .finally(() => pool.end());
