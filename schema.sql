-- Rode este arquivo uma vez no seu banco PostgreSQL:
--   psql -U seu_usuario -d lab_piia -f schema.sql

-- Tabela de cursos, usada para popular o dropdown "Curso" do cadastro.
-- Edite/complete a lista de acordo com os cursos reais da sua instituição.
CREATE TABLE IF NOT EXISTS cursos (
    id      SERIAL PRIMARY KEY,
    nome    VARCHAR(100) UNIQUE NOT NULL
);

INSERT INTO cursos (nome) VALUES
    ('Ciência da Computação'),
    ('Engenharia de Software'),
    ('Sistemas de Informação'),
    ('Administração'),
    ('Economia')
ON CONFLICT (nome) DO NOTHING;

-- Tabela de equipes/times, usada para popular o dropdown "Equipe / Time".
CREATE TABLE IF NOT EXISTS equipes (
    id      SERIAL PRIMARY KEY,
    nome    VARCHAR(100) UNIQUE NOT NULL
);

INSERT INTO equipes (nome) VALUES
    ('Equipe A'),
    ('Equipe B'),
    ('Equipe C')
ON CONFLICT (nome) DO NOTHING;

-- Tabela de usuários (alunos).
-- Login neste sistema é feito só por RA + equipe, sem senha -- por isso não
-- existe coluna de senha aqui. Veja a observação de segurança no README.
CREATE TABLE IF NOT EXISTS users (
    id                SERIAL PRIMARY KEY,
    nome_completo     VARCHAR(150) NOT NULL,
    ra                VARCHAR(20) UNIQUE NOT NULL,
    email             VARCHAR(150) UNIQUE NOT NULL,
    curso_id          INTEGER NOT NULL REFERENCES cursos(id),
    equipe_id         INTEGER NOT NULL REFERENCES equipes(id),
    termos_aceitos    BOOLEAN NOT NULL DEFAULT FALSE,
    criado_em         TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_ra ON users (ra);

-- ============================================================
-- MIGRAÇÃO: se você já tinha rodado a versão antiga deste schema.sql
-- (com colunas `login` e `senha_hash`), o CREATE TABLE acima não faz nada
-- porque a tabela `users` já existe. Rode estes comandos manualmente para
-- atualizar a tabela existente para o novo formato:
--
-- ALTER TABLE users ADD COLUMN IF NOT EXISTS nome_completo VARCHAR(150);
-- ALTER TABLE users ADD COLUMN IF NOT EXISTS ra VARCHAR(20);
-- ALTER TABLE users ADD COLUMN IF NOT EXISTS email VARCHAR(150);
-- ALTER TABLE users ADD COLUMN IF NOT EXISTS curso_id INTEGER REFERENCES cursos(id);
-- ALTER TABLE users ADD COLUMN IF NOT EXISTS equipe_id INTEGER REFERENCES equipes(id);
-- ALTER TABLE users ADD COLUMN IF NOT EXISTS termos_aceitos BOOLEAN NOT NULL DEFAULT FALSE;
-- -- Depois de confirmar que não há dados importantes nas contas antigas
-- -- (eram só testes), pode limpar a tabela e aplicar as restrições NOT NULL/UNIQUE:
-- -- DELETE FROM users;
-- -- ALTER TABLE users ALTER COLUMN nome_completo SET NOT NULL;
-- -- ALTER TABLE users ALTER COLUMN ra SET NOT NULL;
-- -- ALTER TABLE users ALTER COLUMN email SET NOT NULL;
-- -- ALTER TABLE users ALTER COLUMN curso_id SET NOT NULL;
-- -- ALTER TABLE users ALTER COLUMN equipe_id SET NOT NULL;
-- -- ALTER TABLE users ADD CONSTRAINT users_ra_key UNIQUE (ra);
-- -- ALTER TABLE users ADD CONSTRAINT users_email_key UNIQUE (email);
-- -- ALTER TABLE users DROP COLUMN IF EXISTS login;
-- -- ALTER TABLE users DROP COLUMN IF EXISTS senha_hash;
-- ============================================================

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

