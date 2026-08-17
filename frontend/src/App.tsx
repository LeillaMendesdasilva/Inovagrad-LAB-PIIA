import { useEffect, useState } from 'react';
import LoginPage from './components/LoginPage';
import RegisterPage from './components/RegisterPage';
import Dashboard from './components/Dashboard';
import { api } from './lib/api';

export default function App() {
  // 'checando' | 'login' | 'register' | 'dashboard'
  const [tela, setTela] = useState('checando');
  const [usuario, setUsuario] = useState(null);

  // Ao carregar a página, verifica se já existe uma sessão ativa
  // (cookie de sessão válido) para pular direto pro dashboard.
  useEffect(() => {
    api
      .me()
      .then((data) => {
        setUsuario(data);
        setTela('dashboard');
      })
      .catch(() => setTela('login'));
  }, []);

  if (tela === 'checando') {
    return (
      <div className="auth-shell">
        <p style={{ color: 'var(--muted-foreground)' }}>Carregando...</p>
      </div>
    );
  }

  if (tela === 'dashboard') {
    return (
      <Dashboard
        usuario={usuario}
        onLoggedOut={() => {
          setUsuario(null);
          setTela('login');
        }}
      />
    );
  }

  if (tela === 'register') {
    return (
      <RegisterPage
        onRegistered={() => setTela('login')}
        onGoToLogin={() => setTela('login')}
      />
    );
  }

  return (
    <LoginPage
      onLoggedIn={(u) => {
        setUsuario(u);
        setTela('dashboard');
      }}
      onGoToRegister={() => setTela('register')}
    />
  );
}
