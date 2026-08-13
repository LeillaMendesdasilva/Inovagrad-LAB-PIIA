const registerForm = document.getElementById('register-form');
const loginInput = document.getElementById('login-input');
const senhaInput = document.getElementById('senha-input');
const confirmaSenhaInput = document.getElementById('confirma-senha-input');
const registerError = document.getElementById('register-error');
const registerSuccess = document.getElementById('register-success');

registerForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  registerError.textContent = '';
  registerSuccess.textContent = '';

  const login = loginInput.value.trim();
  const senha = senhaInput.value.trim();
  const confirmaSenha = confirmaSenhaInput.value.trim();

  if (!login || !senha || !confirmaSenha) {
    registerError.textContent = 'Preencha todos os campos.';
    return;
  }
  if (senha.length < 6) {
    registerError.textContent = 'A senha precisa ter pelo menos 6 caracteres.';
    return;
  }
  if (senha !== confirmaSenha) {
    registerError.textContent = 'As senhas não coincidem.';
    return;
  }

  const submitBtn = registerForm.querySelector('button[type="submit"]');
  submitBtn.disabled = true;

  try {
    const res = await fetch('/api/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ login, senha }),
    });
    const data = await res.json();

    if (!res.ok) {
      registerError.textContent = data.erro || 'Não foi possível criar a conta.';
      return;
    }

    registerSuccess.textContent = 'Conta criada com sucesso! Redirecionando para o login...';
    setTimeout(() => { window.location.href = 'login.html'; }, 1200);
  } catch (err) {
    console.error(err);
    registerError.textContent = 'Erro de conexão com o servidor.';
  } finally {
    submitBtn.disabled = false;
  }
});
