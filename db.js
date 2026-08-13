require('dotenv').config();
const { Pool } = require('pg');

// A string de conexão vem do arquivo .env (veja .env.example).
// Exemplo: postgres://usuario:senha@localhost:5432/ia_genilso
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

pool.on('error', (err) => {
  console.error('Erro inesperado no pool do PostgreSQL:', err);
});

module.exports = pool;
