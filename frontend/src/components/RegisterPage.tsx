import { useEffect, useState } from 'react';
import { api } from '../lib/api';

export default function RegisterPage({ onRegistered, onGoToLogin }) {
  const [cursos, setCursos] = useState([]);
  const [equipes, setEquipes] = useState([]);

  const [nomeCompleto, setNomeCompleto] = useState('');
  const [ra, setRa] = useState('');
  const [email, setEmail] = useState('');
  const [cursoId, setCursoId] = useState('');
  const [equipeId, setEquipeId] = useState('');
  const [termosAceitos, setTermosAceitos] = useState(false);

  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');
  const [carregando, setCarregando] = useState(false);

  useEffect(() => {
    Promise.all([api.getCursos(), api.getEquipes()])
      .then(([cursosData, equipesData]) => {
        setCursos(cursosData.cursos || []);
        setEquipes(equipesData.equipes || []);
      })
      .catch(() => setErro('Não foi possível carregar cursos/equipes. Verifique se o servidor está rodando.'));
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    setErro('');
    setSucesso('');

    if (!nomeCompleto.trim() || !ra.trim() || !email.trim() || !cursoId || !equipeId) {
      setErro('Preencha todos os campos.');
      return;
    }
    if (!termosAceitos) {
      setErro('É preciso concordar com os Termos de Uso e a Política de Privacidade.');
      return;
    }

    setCarregando(true);
    try {
      await api.register({
        nomeCompleto: nomeCompleto.trim(),
        ra: ra.trim(),
        email: email.trim(),
        cursoId: Number(cursoId),
        equipeId: Number(equipeId),
        termosAceitos,
      });
      setSucesso('Conta criada com sucesso! Redirecionando para o login...');
      setTimeout(() => onRegistered(), 1200);
    } catch (err) {
      setErro(err.message);
    } finally {
      setCarregando(false);
    }
  }

  return (
    <div className="auth-shell">
      <div className="auth-card" style={{ maxWidth: 440 }}>
        <h1 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 700, textAlign: 'center' }}>
          Criar Conta
        </h1>
        <p style={{ margin: '8px 0 24px', textAlign: 'center', color: 'var(--muted-foreground)', fontSize: '0.9rem' }}>
          Preencha seus dados acadêmicos
        </p>

        <form onSubmit={handleSubmit}>
          <div style={{ marginBottom: 16 }}>
            <label className="field-label" htmlFor="nome">Nome completo</label>
            <input
              id="nome"
              className="field-input"
              placeholder="Maria Oliveira"
              value={nomeCompleto}
              onChange={(e) => setNomeCompleto(e.target.value)}
              autoComplete="name"
            />
          </div>

          <div style={{ marginBottom: 16 }}>
            <label className="field-label" htmlFor="ra">RA — Registro Acadêmico</label>
            <input
              id="ra"
              className="field-input"
              placeholder="Ex.: 2024001234"
              value={ra}
              onChange={(e) => setRa(e.target.value)}
              inputMode="numeric"
              autoComplete="off"
            />
          </div>

          <div style={{ marginBottom: 16 }}>
            <label className="field-label" htmlFor="email">E-mail institucional</label>
            <input
              id="email"
              type="email"
              className="field-input"
              placeholder="aluno@universidade.edu.br"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
            />
          </div>

          <div style={{ marginBottom: 16 }}>
            <label className="field-label" htmlFor="curso">Curso</label>
            <select
              id="curso"
              className="field-select"
              value={cursoId}
              onChange={(e) => setCursoId(e.target.value)}
            >
              <option value="">Selecione seu curso</option>
              {cursos.map((c) => (
                <option key={c.id} value={c.id}>{c.nome}</option>
              ))}
            </select>
          </div>

          <div style={{ marginBottom: 18 }}>
            <label className="field-label" htmlFor="equipe">Equipe / Time</label>
            <select
              id="equipe"
              className="field-select"
              value={equipeId}
              onChange={(e) => setEquipeId(e.target.value)}
            >
              <option value="">Selecione sua equipe</option>
              {equipes.map((eq) => (
                <option key={eq.id} value={eq.id}>{eq.nome}</option>
              ))}
            </select>
          </div>

          <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', marginBottom: 20, fontSize: '0.85rem', color: 'var(--muted-foreground)', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={termosAceitos}
              onChange={(e) => setTermosAceitos(e.target.checked)}
              style={{ marginTop: 3, accentColor: 'var(--accent-green)', width: 16, height: 16, flexShrink: 0 }}
            />
            <span>
              Concordo com os{' '}
              <span style={{ color: 'var(--accent-green)', fontWeight: 600 }}>Termos de Uso</span> e com a{' '}
              <span style={{ color: 'var(--accent-green)', fontWeight: 600 }}>Política de Privacidade</span>
            </span>
          </label>

          {erro && <p className="field-error" style={{ marginBottom: 14 }}>{erro}</p>}
          {sucesso && <p style={{ color: 'var(--accent-green)', fontSize: '0.85rem', marginBottom: 14 }}>{sucesso}</p>}

          <button
            type="submit"
            disabled={carregando}
            style={{
              width: '100%',
              padding: '13px 0',
              borderRadius: 10,
              border: 'none',
              background: 'var(--primary)',
              color: 'var(--primary-foreground)',
              fontWeight: 700,
              fontSize: '0.95rem',
              cursor: carregando ? 'not-allowed' : 'pointer',
              opacity: carregando ? 0.7 : 1,
            }}
          >
            {carregando ? 'Criando conta...' : 'Criar minha conta'}
          </button>
        </form>

        <p style={{ textAlign: 'center', marginTop: 18, fontSize: '0.88rem', color: 'var(--muted-foreground)' }}>
          Já tem conta?{' '}
          <button
            type="button"
            onClick={onGoToLogin}
            style={{ background: 'none', border: 'none', color: 'var(--accent-green)', fontWeight: 700, cursor: 'pointer', padding: 0 }}
          >
            Entrar
          </button>
        </p>

        <div className="dots">
          {[0, 1, 2, 3, 4].map((i) => (
            <span key={i} className={`dot ${i === 2 ? 'active' : ''}`} />
          ))}
        </div>
      </div>
    </div>
  );
}
