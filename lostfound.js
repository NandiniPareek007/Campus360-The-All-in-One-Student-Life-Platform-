function apiBase() {
  const isDifferentPort = window.location.port && window.location.port !== '8000';
  return isDifferentPort ? `${window.location.protocol}//${window.location.hostname}:8000` : '';
}

async function lfAnalyze() {
  const videoEl = document.getElementById('lfVideo');
  const queryEl = document.getElementById('lfQuery');
  const err = document.getElementById('lfError');
  const out = document.getElementById('lfResult');
  const busy = document.getElementById('lfBusy');
  err.classList.add('d-none');
  out.textContent = '';

  const file = videoEl.files && videoEl.files[0];
  const q = (queryEl.value || '').trim();
  if (!file) {
    err.textContent = 'Upload a video.';
    err.classList.remove('d-none');
    return;
  }
  if (!q) {
    err.textContent = 'Describe the object to find.';
    err.classList.remove('d-none');
    return;
  }

  out.textContent = 'Analyzing video with AI…';
  busy.classList.remove('d-none');
  try {
    const form = new FormData();
    form.append('file', file);
    form.append('query', q);
    const res = await fetch(`${apiBase()}/lostfound/analyze`, { method: 'POST', body: form });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Analysis failed');
    const text = data.result || '';
    out.innerHTML = linkifyTimestamps(escapeHtml(text));
  } catch (e) {
    err.textContent = e.message;
    err.classList.remove('d-none');
    out.textContent = '';
  }
  busy.classList.add('d-none');
}

document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('lfAnalyze').addEventListener('click', lfAnalyze);
  document.getElementById('lfClear').addEventListener('click', () => {
    document.getElementById('lfVideo').value = '';
    document.getElementById('lfQuery').value = '';
    document.getElementById('lfError').classList.add('d-none');
    document.getElementById('lfResult').textContent = '';
    document.getElementById('lfPreview').removeAttribute('src');
    document.getElementById('lfPreviewWrap').classList.add('d-none');
    document.getElementById('lfMeta').textContent = '';
  });
  // Example chips
  document.querySelectorAll('.chip[data-example]').forEach(ch => {
    ch.addEventListener('click', () => {
      document.getElementById('lfQuery').value = ch.getAttribute('data-example');
    });
  });
  // Drag & drop
  const drop = document.getElementById('lfDrop');
  const fileInput = document.getElementById('lfVideo');
  drop.addEventListener('click', () => fileInput.click());
  ;['dragenter','dragover'].forEach(ev => drop.addEventListener(ev, (e)=>{ e.preventDefault(); e.stopPropagation(); drop.classList.add('dragover'); }));
  ;['dragleave','drop'].forEach(ev => drop.addEventListener(ev, (e)=>{ e.preventDefault(); e.stopPropagation(); drop.classList.remove('dragover'); }));
  drop.addEventListener('drop', (e) => {
    const f = e.dataTransfer.files && e.dataTransfer.files[0];
    if (f) { fileInput.files = e.dataTransfer.files; fileChanged(fileInput); }
  });
  fileInput.addEventListener('change', () => fileChanged(fileInput));
  // Copy
  document.getElementById('lfCopy').addEventListener('click', async () => {
    const text = document.getElementById('lfResult').innerText || '';
    try { await navigator.clipboard.writeText(text); } catch {}
  });
});

function fileChanged(input){
  const f = input.files && input.files[0];
  if (!f) return;
  const ok = (window.validateSize ? window.validateSize(input) : true);
  if (!ok) return;
  const url = URL.createObjectURL(f);
  const v = document.getElementById('lfPreview');
  v.src = url;
  document.getElementById('lfPreviewWrap').classList.remove('d-none');
  document.getElementById('lfMeta').textContent = `${f.name} • ${(f.size/1024/1024).toFixed(2)} MB`;
}

function escapeHtml(str){
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

// Turn 00:12 or 1:23:45 into clickable spans
function linkifyTimestamps(text){
  const re = /\b(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\b/g; // h?:mm:ss or m:ss
  return text.replace(re, (m, h, m2, s)=>{
    let secs = 0;
    if (s !== undefined) {
      const mm = m2 !== undefined ? parseInt(m2,10) : parseInt(h||'0',10);
      const hh = m2 !== undefined ? parseInt(h||'0',10) : 0;
      secs = (hh*3600) + (mm*60) + parseInt(s,10);
    }
    return `<span class="timestamp" data-secs="${secs}">${m}</span>`;
  }).replace(/\n/g,'<br>');
}

// Seek video on timestamp click
document.addEventListener('click', (e)=>{
  const t = e.target;
  if (t.classList && t.classList.contains('timestamp')){
    const secs = parseInt(t.getAttribute('data-secs')||'0',10);
    const v = document.getElementById('lfPreview');
    if (!isNaN(secs) && v && v.src){ v.currentTime = secs; v.play(); }
  }
});
