const tabAluno = document.getElementById('tab-aluno');
const tabProfessor = document.getElementById('tab-professor');
const alunoForm = document.getElementById('aluno-form');
const professorForm = document.getElementById('professor-form');

const raInput = document.getElementById('ra-input');
const equipeSelect = document.getElementById('equipe-select');
const alunoError = document.getElementById('aluno-error');

const loginInput = document.getElementById('login-input');
const senhaInput = document.getElementById('senha-input');
const professorError = document.getElementById('professor-error');

// Mesma regra do servidor e do banco: "a" + 7 números.
const RA_REGEX = /^a\d{7}$/;

// ---------- Abas ----------
function mostrarAba(aba) {
  const aluno = aba === 'aluno';
  tabAluno.classList.toggle('active', aluno);
  tabProfessor.classList.toggle('active', !aluno);
  tabAluno.setAttribute('aria-selected', String(aluno));
  tabProfessor.setAttribute('aria-selected', String(!aluno));
  alunoForm.hidden = !aluno;
  professorForm.hidden = aluno;
  alunoError.textContent = '';
  professorError.textContent = '';
}

tabAluno.addEventListener('click', () => mostrarAba('aluno'));
tabProfessor.addEventListener('click', () => mostrarAba('professor'));

// ---------- Lista de equipes (vem do banco) ----------
(async function carregarEquipes() {
  try {
    const res = await fetch('/api/equipes');
    const data = await res.json();
    equipeSelect.innerHTML = '<option value="">Selecione sua equipe</option>';
    for (const nome of data.equipes || []) {
      const opt = document.createElement('option');
      opt.value = nome;
      opt.textContent = nome;
      equipeSelect.appendChild(opt);
    }
  } catch (err) {
    console.error(err);
    equipeSelect.innerHTML = '<option value="">Erro ao carregar equipes</option>';
  }
})();

// ---------- Envio ----------
async function enviarLogin(form, payload, errorEl) {
  const submitBtn = form.querySelector('button[type="submit"]');
  submitBtn.disabled = true;

  try {
    const res = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      errorEl.textContent = data.erro || 'Não foi possível fazer login.';
      return;
    }

    window.location.href = 'chat.html';
  } catch (err) {
    console.error(err);
    errorEl.textContent = 'Erro de conexão com o servidor.';
  } finally {
    submitBtn.disabled = false;
  }
}

alunoForm.addEventListener('submit', (e) => {
  e.preventDefault();
  alunoError.textContent = '';

  const ra = raInput.value.trim().toLowerCase();
  const equipe = equipeSelect.value;

  if (!RA_REGEX.test(ra)) {
    alunoError.textContent = 'RA inválido. Use a letra "a" seguida de 7 números (ex.: a1234567).';
    return;
  }
  if (!equipe) {
    alunoError.textContent = 'Selecione a sua equipe.';
    return;
  }

  enviarLogin(alunoForm, { ra, equipe }, alunoError);
});

professorForm.addEventListener('submit', (e) => {
  e.preventDefault();
  professorError.textContent = '';

  const login = loginInput.value.trim();
  const senha = senhaInput.value; // senha não leva trim

  if (!login || !senha) {
    professorError.textContent = 'Preencha login e senha para continuar.';
    return;
  }

  enviarLogin(professorForm, { login, senha }, professorError);
});
