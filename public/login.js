const loginForm = document.getElementById('login-form');
const loginInput = document.getElementById('login-input');
const senhaInput = document.getElementById('senha-input');
const loginError = document.getElementById('login-error');

loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  loginError.textContent = '';

  const login = loginInput.value.trim();
  const senha = senhaInput.value.trim();

  if (!login || !senha) {
    loginError.textContent = 'Preencha login e senha para continuar.';
    return;
  }

  const submitBtn = loginForm.querySelector('button[type="submit"]');
  submitBtn.disabled = true;

  try {
    const res = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ login, senha }),
    });
    const data = await res.json();

    if (!res.ok) {
      loginError.textContent = data.erro || 'Não foi possível fazer login.';
      return;
    }

    window.location.href = 'chat.html';
  } catch (err) {
    console.error(err);
    loginError.textContent = 'Erro de conexão com o servidor.';
  } finally {
    submitBtn.disabled = false;
  }
});
