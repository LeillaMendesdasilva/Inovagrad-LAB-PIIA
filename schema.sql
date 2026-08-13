-- Rode este arquivo uma vez no seu banco PostgreSQL:
--   psql -U seu_usuario -d ia_genilso -f schema.sql

-- Tabela de usuários
CREATE TABLE IF NOT EXISTS users (
    id            SERIAL PRIMARY KEY,
    login         VARCHAR(50) UNIQUE NOT NULL,
    senha_hash    VARCHAR(255) NOT NULL,
    criado_em     TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Tabela de sessões, usada pelo connect-pg-simple para manter o login
-- do usuário guardado no próprio Postgres (em vez de na memória do processo).
CREATE TABLE IF NOT EXISTS "session" (
    "sid"    VARCHAR NOT NULL COLLATE "default",
    "sess"   JSON NOT NULL,
    "expire" TIMESTAMP(6) NOT NULL
)
WITH (OIDS = FALSE);

ALTER TABLE "session"
    DROP CONSTRAINT IF EXISTS "session_pkey";

ALTER TABLE "session"
    ADD CONSTRAINT "session_pkey" PRIMARY KEY ("sid") NOT DEFERRABLE INITIALLY IMMEDIATE;

CREATE INDEX IF NOT EXISTS "IDX_session_expire" ON "session" ("expire");

-- Log de conversas: guarda cada pergunta do aluno e a resposta da IA.
-- Serve tanto para auditoria (ex.: checar se a IA "vazou" a resposta pronta)
-- quanto como dado bruto para a análise do seu trabalho de IC.
CREATE TABLE IF NOT EXISTS conversas (
    id                  SERIAL PRIMARY KEY,
    user_id             INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    pergunta            TEXT NOT NULL,
    resposta            TEXT,
    modelo              VARCHAR(50),
    vazou_detectado     BOOLEAN,       -- true se a 1ª resposta entregou a solução pronta
    motivo_auditoria    TEXT,          -- justificativa curta dada pelo auditor
    reescrita_aplicada  BOOLEAN NOT NULL DEFAULT FALSE, -- true se precisou reescrever a resposta
    criado_em           TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_conversas_user_id ON conversas (user_id);
CREATE INDEX IF NOT EXISTS idx_conversas_criado_em ON conversas (criado_em);

-- Se você já tinha a tabela `conversas` criada antes desta atualização,
-- rode as linhas abaixo manualmente para adicionar as colunas novas:
-- ALTER TABLE conversas ADD COLUMN IF NOT EXISTS vazou_detectado BOOLEAN;
-- ALTER TABLE conversas ADD COLUMN IF NOT EXISTS motivo_auditoria TEXT;
-- ALTER TABLE conversas ADD COLUMN IF NOT EXISTS reescrita_aplicada BOOLEAN NOT NULL DEFAULT FALSE;

