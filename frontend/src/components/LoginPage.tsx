import { useEffect, useState } from 'react';
import { api } from '../lib/api';

export default function LoginPage({ onLoggedIn, onGoToRegister }) {
  const [equipes, setEquipes] = useState([]);
  const [ra, setRa] = useState('');
  const [equipeId, setEquipeId] = useState('');
  const [erro, setErro] = useState('');
  const [carregando, setCarregando] = useState(false);

  useEffect(() => {
    api
      .getEquipes()
      .then((data) => setEquipes(data.equipes || []))
      .catch(() => setErro('Não foi possível carregar as equipes. Verifique se o servidor está rodando.'));
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    setErro('');

    if (!ra.trim() || !equipeId) {
      setErro('Informe seu RA e selecione sua equipe.');
      return;
    }

    setCarregando(true);
    try {
      const data = await api.login({ ra: ra.trim(), equipeId: Number(equipeId) });
      onLoggedIn(data.usuario);
    } catch (err) {
      setErro(err.message);
    } finally {
      setCarregando(false);
    }
  }

  return (
    <div className="auth-shell">
      <div style={{ width: '100%', maxWidth: 420 }}>
        {/* Logo / cabeçalho */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 24 }}>
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: 12,
              background: 'linear-gradient(135deg, #2f7fd1, #1c5faa)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <BarChartIcon />
          </div>
          <div>
            <div style={{ fontWeight: 700, fontSize: '1.15rem', lineHeight: 1.1 }}>EconoGraph</div>
            <div
              style={{
                color: 'var(--accent-green)',
                fontSize: '0.68rem',
                fontWeight: 700,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
              }}
            >
              Análise de viabilidade econômica
            </div>
          </div>
        </div>

        <div className="auth-card">
          <h1 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 700, textAlign: 'center' }}>
            Bem-vindo de volta
          </h1>
          <p style={{ margin: '8px 0 24px', textAlign: 'center', color: 'var(--muted-foreground)', fontSize: '0.9rem' }}>
            Informe seu RA e equipe para acessar
          </p>

          <form onSubmit={handleSubmit}>
            <div style={{ marginBottom: 18 }}>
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

            <div
              style={{
                display: 'flex',
                gap: 10,
                background: 'var(--muted)',
                borderRadius: 10,
                padding: '12px 14px',
                marginBottom: 20,
                fontSize: '0.82rem',
                color: 'var(--muted-foreground)',
                lineHeight: 1.45,
              }}
            >
              <span>#</span>
              <span>
                Seu <strong style={{ color: 'var(--foreground)' }}>RA</strong> é o número de matrícula
                fornecido pela instituição. Em caso de dúvida, consulte sua secretaria acadêmica.
              </span>
            </div>

            {erro && <p className="field-error" style={{ marginBottom: 14 }}>{erro}</p>}

            <button
              type="submit"
              disabled={carregando}
              style={{
                width: '100%',
                padding: '13px 0',
                borderRadius: 10,
                border: 'none',
                background: 'var(--accent-blue)',
                color: '#fff',
                fontWeight: 700,
                fontSize: '0.95rem',
                cursor: carregando ? 'not-allowed' : 'pointer',
                opacity: carregando ? 0.7 : 1,
              }}
            >
              {carregando ? 'Entrando...' : 'Acessar plataforma'}
            </button>
          </form>

          <p style={{ textAlign: 'center', marginTop: 18, fontSize: '0.88rem', color: 'var(--muted-foreground)' }}>
            Ainda não tem conta?{' '}
            <button
              type="button"
              onClick={onGoToRegister}
              style={{ background: 'none', border: 'none', color: 'var(--accent-green)', fontWeight: 700, cursor: 'pointer', padding: 0 }}
            >
              Criar agora
            </button>
          </p>

          <div className="dots">
            {[0, 1, 2, 3, 4].map((i) => (
              <span key={i} className={`dot ${i === 2 ? 'active' : ''}`} />
            ))}
          </div>
        </div>

        <p style={{ textAlign: 'center', marginTop: 24, fontSize: '0.78rem', color: 'var(--muted-foreground)' }}>
          © 2026 EconoGraph · Sistema Inteligente de Análise
        </p>
      </div>
    </div>
  );
}

function BarChartIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M4 20V10M12 20V4M20 20V14" stroke="white" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
