// URL do back-end (Express). Em desenvolvimento aponta pro localhost:3000.
// Em produção, defina VITE_API_URL no .env do front-end com a URL real da API.
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

async function apiFetch(path: string, options: RequestInit = {}): Promise<any> {
  const res = await fetch(`${API_URL}${path}`, {
    credentials: 'include', // necessário para o cookie de sessão ir/vir entre front e back
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  let data: any = {};
  try {
    data = await res.json();
  } catch {
    // resposta sem corpo JSON (ex.: erro 500 genérico) -- segue com data = {}
  }

  if (!res.ok) {
    throw new Error(data.erro || 'Ocorreu um erro ao falar com o servidor.');
  }

  return data;
}

export const api = {
  getCursos: () => apiFetch('/api/cursos'),
  getEquipes: () => apiFetch('/api/equipes'),

  register: (payload) =>
    apiFetch('/api/register', { method: 'POST', body: JSON.stringify(payload) }),

  login: (payload) =>
    apiFetch('/api/login', { method: 'POST', body: JSON.stringify(payload) }),

  logout: () => apiFetch('/api/logout', { method: 'POST' }),

  me: () => apiFetch('/api/me'),

  ask: (pergunta: string) =>
    apiFetch('/api/ask', { method: 'POST', body: JSON.stringify({ pergunta }) }),
};
