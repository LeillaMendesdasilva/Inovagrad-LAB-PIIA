// Cria/atualiza as tabelas rodando o schema.sql no banco de DATABASE_URL.
// Pode rodar quantas vezes quiser: o schema só acrescenta o que falta.
// Uso: node setup-db.js   (o Render roda isto antes de iniciar o servidor)

require('dotenv').config();

const fs = require('fs');
const path = require('path');
const pool = require('./db');

async function main() {
  const sql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  await pool.query(sql);
  console.log('Banco de dados pronto (schema.sql aplicado).');
}

main()
  .catch((err) => {
    console.error('Erro ao aplicar o schema.sql:', err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
