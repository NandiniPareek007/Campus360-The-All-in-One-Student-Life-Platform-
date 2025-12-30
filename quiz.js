let QUIZ_SESSION_ID = '';

function apiBase() {
  const isDifferentPort = window.location.port && window.location.port !== '8000';
  return isDifferentPort ? `${window.location.protocol}//${window.location.hostname}:8000` : '';
}

function append(role, text) {
  const box = document.getElementById('quizChat');
  const wrap = document.createElement('div');
  wrap.className = `msg ${role}`;
  const bubble = document.createElement('div');
  bubble.className = `bubble ${role === 'user' ? 'user' : 'ai'}`;
  bubble.textContent = text;
  wrap.appendChild(bubble);
  box.appendChild(wrap);
  box.scrollTop = box.scrollHeight;
}

async function startQuiz() {
  const fileEl = document.getElementById('quizFile');
  const topicEl = document.getElementById('quizTopic');
  const typeEl = document.getElementById('quizType');
  const maxEl = document.getElementById('quizMax');
  const err = document.getElementById('quizError');
  err.classList.add('d-none');
  document.getElementById('quizChat').innerHTML = '';
  QUIZ_SESSION_ID = '';

  const form = new FormData();
  const file = fileEl.files && fileEl.files[0];
  if (file) form.append('file', file);
  const topic = (topicEl.value || '').trim();
  if (topic) form.append('topic', topic);
  form.append('testType', typeEl.value);
  form.append('maxQuestions', maxEl.value || '10');

  try {
    const res = await fetch(`${apiBase()}/quiz_start`, { method: 'POST', body: form });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to start quiz');
    QUIZ_SESSION_ID = data.sessionId;
    append('ai', data.message || '(no question)');
  } catch (e) {
    err.textContent = e.message;
    err.classList.remove('d-none');
  }
}

async function submitAnswer() {
  if (!QUIZ_SESSION_ID) return;
  const ansEl = document.getElementById('quizAnswer');
  const err = document.getElementById('quizError');
  err.classList.add('d-none');
  const answer = (ansEl.value || '').trim();
  if (!answer) return;

  append('user', answer);
  ansEl.value = '';

  const form = new FormData();
  form.append('sessionId', QUIZ_SESSION_ID);
  form.append('answer', answer);

  try {
    const res = await fetch(`${apiBase()}/quiz_answer`, { method: 'POST', body: form });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to submit answer');
    append('ai', data.message || '(no response)');
  } catch (e) {
    err.textContent = e.message;
    err.classList.remove('d-none');
  }
}

document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('startQuiz').addEventListener('click', startQuiz);
  document.getElementById('submitAnswer').addEventListener('click', submitAnswer);
  document.getElementById('quizAnswer').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submitAnswer();
    }
  });
  document.getElementById('clearQuiz').addEventListener('click', () => {
    QUIZ_SESSION_ID = '';
    document.getElementById('quizFile').value = '';
    document.getElementById('quizTopic').value = '';
    document.getElementById('quizType').value = 'mcq';
    document.getElementById('quizMax').value = '10';
    document.getElementById('quizChat').innerHTML = '';
    document.getElementById('quizError').classList.add('d-none');
  });
});
