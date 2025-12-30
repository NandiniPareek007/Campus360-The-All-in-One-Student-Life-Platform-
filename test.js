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

function renderTest(json) {
  if (!json || !json.questions) return '<div class="text-danger">No questions returned.</div>';
  const meta = json.metadata || {};
  let html = '';
  html += `<div class="mb-2"><span class="badge text-bg-primary">${escapeHtml(meta.test_type || 'N/A')}</span> <span class="badge text-bg-dark">difficulty: ${escapeHtml(meta.difficulty || 'hard')}</span> <span class="badge text-bg-secondary">questions: ${escapeHtml(String(meta.num_questions || json.questions.length))}</span></div>`;
  html += '<ol class="mt-3">';
  for (const q of json.questions) {
    html += `<li class="mb-3"><div class="fw-semibold">${escapeHtml(q.question || '')}</div>`;
    html += `<div class="text-muted small">Type: ${escapeHtml(q.type || 'N/A')} • Time: ${escapeHtml(String(q.time_sec || ''))} sec</div>`;
    if (q.type === 'mcq' && Array.isArray(q.options)) {
      html += '<ul class="mt-2">';
      for (const opt of q.options) html += `<li>${escapeHtml(opt)}</li>`;
      html += '</ul>';
      if (q.answer) html += `<div class="mt-1"><strong>Answer:</strong> ${escapeHtml(q.answer)}</div>`;
      if (q.explanation) html += `<div class="small text-muted">${escapeHtml(q.explanation)}</div>`;
    } else if (q.type === 'theory') {
      if (Array.isArray(q.expected_points)) {
        html += '<div class="mt-2"><strong>Expected points:</strong><ul>';
        for (const p of q.expected_points) html += `<li>${escapeHtml(p)}</li>`;
        html += '</ul></div>';
      }
      if (q.rubric) html += `<div class="small text-muted">${escapeHtml(q.rubric)}</div>`;
    }
    html += '</li>';
  }
  html += '</ol>';
  return html;
}

async function generateTest() {
  const fileEl = document.getElementById('testFile');
  const topicEl = document.getElementById('topic');
  const typeEl = document.getElementById('testType');
  const numEl = document.getElementById('numQuestions');
  const err = document.getElementById('genError');
  const results = document.getElementById('results');
  err.classList.add('d-none');

  const form = new FormData();
  const file = fileEl.files && fileEl.files[0];
  if (file) form.append('file', file);
  const topic = (topicEl.value || '').trim();
  if (topic) form.append('topic', topic);
  form.append('testType', typeEl.value);
  form.append('numQuestions', numEl.value || '10');

  results.innerHTML = '<div class="text-muted">Generating test...</div>';
  try {
    const res = await fetch(`${apiBase()}/generate_test`, { method: 'POST', body: form });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Generation failed');
    if (data.questions) {
      results.innerHTML = renderTest(data);
    } else {
      results.innerHTML = `<pre class="small">${escapeHtml(JSON.stringify(data, null, 2))}</pre>`;
    }
  } catch (e) {
    err.textContent = e.message;
    err.classList.remove('d-none');
    results.innerHTML = '';
  }
}

document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('genBtn').addEventListener('click', generateTest);
  document.getElementById('clearBtn').addEventListener('click', () => {
    document.getElementById('testFile').value = '';
    document.getElementById('topic').value = '';
    document.getElementById('testType').value = 'mcq';
    document.getElementById('numQuestions').value = '10';
    document.getElementById('genError').classList.add('d-none');
    document.getElementById('results').innerHTML = '';
  });
});
