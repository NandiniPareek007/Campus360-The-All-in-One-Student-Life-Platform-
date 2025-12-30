# Student360

## Resume Analyzer (Frontend + Backend)

This adds a professional Resume Analyzer page (`resume.html` + `resume.js`) and a lightweight Flask backend (`app.py`) that extracts text from PDF/DOCX and calls Google AI (Gemma) to return a structured analysis.

### Run locally

1) Install backend deps:

```bash
pip3 install -r requirements.txt
```

2) Export your Google API key (optional; backend mocks JSON if absent):

```bash
export GOOGLE_API_KEY="your_api_key_here"
```

3) Start the Flask backend (serves API on port 8000 by default):

```bash
python3 app.py
```

4) In another terminal, serve the static files (or open `resume.html` directly):

```bash
python3 -m http.server 8080
```

Open http://localhost:8080/resume.html and click Analyze Resume. The page calls the backend at `/analyze_resume`.

### Notes
- If `GOOGLE_API_KEY` is not set, the backend returns a mock JSON so the UI still works.
- Supported file types: `.pdf`, `.docx`
- Endpoint: `POST /analyze_resume` (multipart/form-data)
