// Assistant Frontend Logic

let cachedSystemPrompt = '';

function apiBase() {
  const isDifferentPort = window.location.port && window.location.port !== '8000';
  return isDifferentPort ? `${window.location.protocol}//${window.location.hostname}:8000` : '';
}

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderAIHtml(raw) {
  if (!raw) return '';
  // 1) Escape HTML first
  let safe = escapeHtml(raw);
  // 2) Inline formatting
  // **heading** => displayed as heading-like block
  safe = safe.replace(/\*\*(.+?)\*\*/g, '<span class="as-heading">$1</span>');
  // *bold* => bold
  safe = safe.replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, '<strong>$1</strong>');

  // 3) Build block HTML with lists
  const lines = safe.split(/\r?\n/);
  let html = '';
  let inList = false;
  const flushList = () => { if (inList) { html += '</ul>'; inList = false; } };
  for (let line of lines) {
    const trimmed = line.trim();
    if (!trimmed) { flushList(); html += '<br/>'; continue; }
    if (trimmed.startsWith('- ')) {
      if (!inList) { html += '<ul class="mb-2">'; inList = true; }
      const item = trimmed.slice(2).trim();
      html += `<li>${item}</li>`;
      continue;
    }
    // If a heading-like span is alone on the line, make it block
    if (/^<span class=\"as-heading\">.*<\/span>$/.test(trimmed)) {
      flushList();
      html += `<div class="as-heading-line">${trimmed}</div>`;
      continue;
    }
    flushList();
    html += `<p class="mb-2">${trimmed}</p>`;
  }
  flushList();
  return html;
}

function appendMessage(role, text) {
  const chat = document.getElementById('chatBox');
  const wrap = document.createElement('div');
  wrap.className = `msg ${role}`;
  const bubble = document.createElement('div');
  bubble.className = `bubble ${role === 'user' ? 'user' : 'ai'}`;
  if (role === 'ai') {
    bubble.innerHTML = renderAIHtml(text);
  } else {
    bubble.textContent = text;
  }
  wrap.appendChild(bubble);
  chat.appendChild(wrap);
  chat.scrollTop = chat.scrollHeight;
}

async function prepareContext() {
  const fileEl = document.getElementById('contextFile');
  const systemPromptEl = document.getElementById('systemPrompt');
  const err = document.getElementById('prepError');
  err.classList.add('d-none');

  const form = new FormData();
  const file = fileEl.files && fileEl.files[0];
  if (file) form.append('file', file);
  const currentPrompt = (systemPromptEl.value || '').trim();
  if (currentPrompt) form.append('systemPrompt', currentPrompt);

  try {
    const res = await fetch(`${apiBase()}/assistant_query`, { method: 'POST', body: form });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to prepare context');
    cachedSystemPrompt = (data.systemPrompt || currentPrompt || '').trim();
    if (cachedSystemPrompt) systemPromptEl.value = cachedSystemPrompt;
    appendMessage('ai', data.answer || 'Context prepared.');
  } catch (e) {
    err.textContent = e.message;
    err.classList.remove('d-none');
  }
}

async function askQuestion() {
  const qEl = document.getElementById('question');
  const err = document.getElementById('askError');
  const systemPromptEl = document.getElementById('systemPrompt');
  err.classList.add('d-none');

  const q = (qEl.value || '').trim();
  if (!q) return;

  appendMessage('user', q);
  qEl.value = '';

  const form = new FormData();
  form.append('question', q);
  const prompt = (cachedSystemPrompt || systemPromptEl.value || '').trim();
  if (prompt) form.append('systemPrompt', prompt);

  try {
    const res = await fetch(`${apiBase()}/assistant_query`, { method: 'POST', body: form });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Request failed');
    if (data.systemPrompt) {
      cachedSystemPrompt = data.systemPrompt;
      systemPromptEl.value = cachedSystemPrompt;
    }
    appendMessage('ai', data.answer || '(no answer)');
  } catch (e) {
    err.textContent = e.message;
    err.classList.remove('d-none');
  }
}

document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('prepareBtn').addEventListener('click', prepareContext);
  document.getElementById('askBtn').addEventListener('click', askQuestion);
  document.getElementById('question').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      askQuestion();
    }
  });
  document.getElementById('clearBtn').addEventListener('click', () => {
    cachedSystemPrompt = '';
    document.getElementById('systemPrompt').value = '';
    document.getElementById('contextFile').value = '';
    document.getElementById('chatBox').innerHTML = '';
    document.getElementById('prepError').classList.add('d-none');
    document.getElementById('askError').classList.add('d-none');
  });
});
