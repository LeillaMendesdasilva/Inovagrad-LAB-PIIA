const logoutBtn = document.getElementById('logout-btn');
const questionForm = document.getElementById('question-form');
const questionInput = document.getElementById('question-input');
const conversation = document.getElementById('conversation');

// ---------- Garante que só usuário logado veja esta página ----------
(async function checkSession() {
  try {
    const res = await fetch('/api/me');
    if (!res.ok) {
      window.location.href = 'login.html';
    }
  } catch (err) {
    console.error(err);
    window.location.href = 'login.html';
  }
})();

// ---------- Logout ----------
logoutBtn.addEventListener('click', async () => {
  try {
    await fetch('/api/logout', { method: 'POST' });
  } catch (err) {
    console.error(err);
  } finally {
    window.location.href = 'login.html';
  }
});

// ---------- Perguntas ----------
questionForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const question = questionInput.value.trim();
  if (!question) return;

  addBubble(question, 'user');
  questionInput.value = '';
  questionInput.focus();

  const thinking = addBubble('Pensando...', 'assistant');

  try {
    const res = await fetch('/api/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pergunta: question }),
    });
    const data = await res.json();

    if (!res.ok) {
      thinking.textContent = data.erro || 'Ocorreu um erro ao obter a resposta.';
      return;
    }

    thinking.textContent = data.resposta;
  } catch (err) {
    console.error(err);
    thinking.textContent = 'Erro de conexão com o servidor.';
  }
});

function addBubble(text, role) {
  const div = document.createElement('div');
  div.className = 'bubble ' + role;
  div.textContent = text;
  conversation.appendChild(div);
  conversation.scrollTop = conversation.scrollHeight;
  return div;
}
