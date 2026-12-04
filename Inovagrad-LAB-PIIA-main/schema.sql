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


-- =====================================================================
-- EconoGraph: equipes, RA de alunos, perfil de professor e estudos
-- =====================================================================
-- Tudo abaixo pode ser executado mais de uma vez sem erro e sem apagar
-- dados existentes (IF NOT EXISTS / blocos DO que checam antes de criar).

CREATE TABLE IF NOT EXISTS equipes (
    id    SERIAL PRIMARY KEY,
    nome  VARCHAR(30) UNIQUE NOT NULL
);

INSERT INTO equipes (nome)
VALUES ('1'), ('2'), ('3'), ('4'),
       ('5'), ('6'), ('7'), ('8')
ON CONFLICT (nome) DO NOTHING;

-- RA do aluno: a letra "a" seguida de exatamente 7 números (ex.: a1234567).
ALTER TABLE users ADD COLUMN IF NOT EXISTS ra VARCHAR(8);
ALTER TABLE users ADD COLUMN IF NOT EXISTS perfil VARCHAR(20) NOT NULL DEFAULT 'aluno';
ALTER TABLE users ADD COLUMN IF NOT EXISTS equipe_id INTEGER REFERENCES equipes(id);

-- Alunos se identificam por RA + equipe e não têm senha.
-- Professores continuam obrigados a ter senha (ver CHECK abaixo).
ALTER TABLE users ALTER COLUMN senha_hash DROP NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_ra ON users (ra) WHERE ra IS NOT NULL;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_ra_formato_check') THEN
        ALTER TABLE users ADD CONSTRAINT users_ra_formato_check
            CHECK (ra IS NULL OR ra ~ '^a[0-9]{7}$');
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_perfil_check') THEN
        ALTER TABLE users ADD CONSTRAINT users_perfil_check
            CHECK (perfil IN ('aluno', 'professor'));
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_professor_senha_check') THEN
        ALTER TABLE users ADD CONSTRAINT users_professor_senha_check
            CHECK (perfil <> 'professor' OR senha_hash IS NOT NULL);
    END IF;
END $$;

-- Estudos de viabilidade do EconoGraph. Pertencem à EQUIPE (todos os
-- integrantes editam o mesmo estudo). Não há rota de exclusão.
CREATE TABLE IF NOT EXISTS estudos (
    id              SERIAL PRIMARY KEY,
    equipe_id       INTEGER NOT NULL REFERENCES equipes(id),
    criado_por      INTEGER NOT NULL REFERENCES users(id),
    atualizado_por  INTEGER NOT NULL REFERENCES users(id),
    titulo          VARCHAR(160) NOT NULL,
    dados           JSONB NOT NULL DEFAULT '{}'::jsonb,   -- respostas do questionário
    etapa           INTEGER NOT NULL DEFAULT 0 CHECK (etapa BETWEEN 0 AND 4),
    status          VARCHAR(20) NOT NULL DEFAULT 'rascunho'
                        CHECK (status IN ('rascunho', 'concluido')),
    versao          INTEGER NOT NULL DEFAULT 1,           -- evita sobrescrever edição simultânea
    criado_em       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    atualizado_em   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT estudos_dados_objeto CHECK (jsonb_typeof(dados) = 'object')
);

CREATE INDEX IF NOT EXISTS idx_estudos_equipe ON estudos (equipe_id);
CREATE INDEX IF NOT EXISTS idx_estudos_atualizacao ON estudos (atualizado_em DESC);

