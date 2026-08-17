import { useState } from 'react';
import { api } from '../lib/api';

export default function Dashboard({ usuario, onLoggedOut }) {
  const [mensagens, setMensagens] = useState([]);
  const [pergunta, setPergunta] = useState('');
  const [enviando, setEnviando] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    const texto = pergunta.trim();
    if (!texto) return;

    setMensagens((prev) => [...prev, { autor: 'usuario', texto }]);
    setPergunta('');
    setEnviando(true);

    try {
      const data = await api.ask(texto);
      setMensagens((prev) => [...prev, { autor: 'assistente', texto: data.resposta }]);
    } catch (err) {
      setMensagens((prev) => [...prev, { autor: 'assistente', texto: err.message }]);
    } finally {
      setEnviando(false);
    }
  }

  async function handleLogout() {
    try {
      await api.logout();
    } finally {
      onLoggedOut();
    }
  }

  return (
    <div className="auth-shell">
      <div style={{ width: '100%', maxWidth: 640 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <div>
            <div style={{ fontWeight: 700, fontSize: '1.1rem' }}>Olá, {usuario?.nomeCompleto || usuario?.ra}</div>
            <div style={{ color: 'var(--muted-foreground)', fontSize: '0.82rem' }}>EconoGraph · Tutor de IA</div>
          </div>
          <button
            onClick={handleLogout}
            style={{
              background: 'var(--destructive)',
              color: '#fff',
              border: 'none',
              borderRadius: 8,
              padding: '8px 16px',
              fontSize: '0.85rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Sair
          </button>
        </div>

        <div className="auth-card" style={{ maxWidth: '100%' }}>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
              maxHeight: 360,
              overflowY: 'auto',
              marginBottom: 16,
              paddingRight: 4,
            }}
          >
            {mensagens.length === 0 && (
              <p style={{ color: 'var(--muted-foreground)', fontSize: '0.9rem', textAlign: 'center', margin: '24px 0' }}>
                Faça uma pergunta sobre o exercício e o tutor vai te orientar (sem entregar a resposta pronta).
              </p>
            )}
            {mensagens.map((m, i) => (
              <div
                key={i}
                style={{
                  alignSelf: m.autor === 'usuario' ? 'flex-end' : 'flex-start',
                  background: m.autor === 'usuario' ? 'var(--secondary)' : 'var(--muted)',
                  borderRadius: 10,
                  padding: '10px 14px',
                  maxWidth: '85%',
                  fontSize: '0.92rem',
                  lineHeight: 1.4,
                }}
              >
                {m.texto}
              </div>
            ))}
            {enviando && (
              <div style={{ alignSelf: 'flex-start', color: 'var(--muted-foreground)', fontSize: '0.85rem' }}>
                Pensando...
              </div>
            )}
          </div>

          <form onSubmit={handleSubmit} style={{ display: 'flex', gap: 10 }}>
            <input
              className="field-input"
              placeholder="Escreva aqui sua pergunta..."
              value={pergunta}
              onChange={(e) => setPergunta(e.target.value)}
            />
            <button
              type="submit"
              disabled={enviando}
              style={{
                background: 'var(--accent-blue)',
                color: '#fff',
                border: 'none',
                borderRadius: 10,
                padding: '0 20px',
                fontWeight: 700,
                cursor: enviando ? 'not-allowed' : 'pointer',
                opacity: enviando ? 0.7 : 1,
              }}
            >
              →
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
