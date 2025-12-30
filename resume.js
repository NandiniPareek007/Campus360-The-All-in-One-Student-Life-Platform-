// Resume Analyzer Frontend Logic

async function analyzeResume() {
  const fileInput = document.getElementById('resumeFile');
  const targetRole = (document.getElementById('targetRole')?.value || '').trim();
  const jobDescription = (document.getElementById('jobDescription')?.value || '').trim();
  const systemPrompt = document.getElementById('systemPrompt').value || '';
  const errorBox = document.getElementById('errorBox');
  const loading = document.getElementById('loading');
  const analyzeBtn = document.getElementById('analyzeBtn');

  errorBox.classList.add('d-none');

  if (!fileInput.files || !fileInput.files[0]) {
    errorBox.textContent = 'Please upload a resume first (PDF or DOCX).';
    errorBox.classList.remove('d-none');
    return;
  }

  const formData = new FormData();
  formData.append('file', fileInput.files[0]);
  formData.append('systemPrompt', systemPrompt);
  if (targetRole) formData.append('targetRole', targetRole);
  if (jobDescription) formData.append('jobDescription', jobDescription);

  try {
    // Determine API base: if we're on a different port than 8000, point to Flask at 8000
    const isDifferentPort = window.location.port && window.location.port !== '8000';
    const API_BASE = isDifferentPort ? `${window.location.protocol}//${window.location.hostname}:8000` : '';
    loading.classList.remove('d-none');
    analyzeBtn.disabled = true;

  const response = await fetch(`${API_BASE}/analyze_resume`, {
      method: 'POST',
      body: formData,
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(text || `Request failed: ${response.status}`);
    }

    const data = await response.json();

    // The backend returns either a structured JSON or a string under "result"
    let score = '—';
  let skill_gaps = [];
  let suggested_companies = [];
  let subscores = null;
  let notes = '';

    if (data && typeof data === 'object') {
      if (data.result && typeof data.result === 'string') {
        // Try parsing JSON from LLM text if present
        try {
          const parsed = JSON.parse(data.result);
          score = parsed.score ?? score;
          skill_gaps = Array.isArray(parsed.skill_gaps) ? parsed.skill_gaps : skill_gaps;
          suggested_companies = Array.isArray(parsed.suggested_companies) ? parsed.suggested_companies : suggested_companies;
          subscores = parsed.subscores ?? subscores;
          notes = parsed.notes ?? notes;
        } catch (e) {
          // Fallback: attempt to extract simple patterns
          console.warn('Failed to parse JSON from result; falling back to defaults.');
        }
      } else {
        score = data.score ?? score;
        skill_gaps = Array.isArray(data.skill_gaps) ? data.skill_gaps : skill_gaps;
        suggested_companies = Array.isArray(data.suggested_companies) ? data.suggested_companies : suggested_companies;
        subscores = data.subscores ?? subscores;
        notes = data.notes ?? notes;
      }
    }

    // Update UI
    const scoreEl = document.getElementById('score');
    const scoreBar = document.getElementById('scoreBar');
    const gapsEl = document.getElementById('gaps');
    const companiesEl = document.getElementById('companies');

    if (typeof score === 'number') {
      scoreEl.textContent = `${score}`;
      scoreBar.style.width = `${Math.max(0, Math.min(100, score))}%`;
    } else {
      scoreEl.textContent = '—';
      scoreBar.style.width = '0%';
    }

    gapsEl.innerHTML = (skill_gaps || []).map(g => `<li>${g}</li>`).join('');
    companiesEl.innerHTML = (suggested_companies || []).map(c => `<li>${c}</li>`).join('');

    // Optionally show subscores and notes if present
    let extra = document.getElementById('extraMetrics');
    if (!extra) {
      extra = document.createElement('div');
      extra.id = 'extraMetrics';
      extra.className = 'mt-3 text-muted small';
      const scoreCard = document.getElementById('score').closest('.card');
      scoreCard.appendChild(extra);
    }
    if (subscores) {
      const { ats_match, skills, experience, education, clarity } = subscores;
      extra.innerHTML = `Subscores: ATS ${ats_match ?? '-'} / Skills ${skills ?? '-'} / Exp ${experience ?? '-'} / Edu ${education ?? '-'} / Clarity ${clarity ?? '-'}` + (notes ? `<br/>Note: ${notes}` : '');
    } else if (notes) {
      extra.textContent = `Note: ${notes}`;
    } else {
      extra.textContent = '';
    }
  } catch (err) {
    console.error(err);
    errorBox.textContent = `Error: ${err.message}`;
    errorBox.classList.remove('d-none');
  } finally {
    loading.classList.add('d-none');
    analyzeBtn.disabled = false;
  }
}
