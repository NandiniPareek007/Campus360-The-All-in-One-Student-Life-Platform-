import os
from flask import Flask, request, jsonify, send_from_directory, redirect
from flask_cors import CORS
import PyPDF2
import docx
import io
import json
import urllib.request
import urllib.error

import re
# Google GenAI SDK
genai = None
try:
    import google.generativeai as genai
except ImportError:
    genai = None
try:
    # NVIDIA OpenAI-compatible client
    from openai import OpenAI
except Exception:
    OpenAI = None


def create_app():
    app = Flask(__name__, static_url_path='', static_folder='.')
    CORS(app)

    # Hard-coded API keys as requested
    api_key = "ENTER YOUR API KEY"
    google_model = None
    if genai and api_key:
        try:
            genai.configure(api_key=api_key)
            # Initialize a specific model instance
            google_model = genai.GenerativeModel(model_name="gemma-3-27b-it")
        except Exception:
            google_model = None

    # NVIDIA client (separate from resume analyzer)
    nv_api_key = "ENTER YOUR NVIDIA API KEY"
    nv_client = None
    if OpenAI:
        try:
            nv_client = OpenAI(
                base_url="https://integrate.api.nvidia.com/v1",
                api_key=nv_api_key
            )
        except Exception:
            nv_client = None

    # In-memory quiz sessions (simple, non-persistent)
    quiz_sessions = {}
    import secrets
    def _new_session_id():
        return secrets.token_hex(16)

    # In-memory interview sessions
    interview_sessions = {}

    # Lost & Found: dedicated Google GenAI client and API key for video analysis
    # Use only here as requested
    lf_api_key = "ENTER YOUR API KEY"
    lf_client = None
    try:
        if lf_api_key and genai:
            # Note: lost&found uses the google-genai Client API style
            from google import genai as ggenai
            from google.genai import types as gtypes  # noqa: F401 (import hint)
            lf_client = ggenai.Client(api_key=lf_api_key)
    except Exception:
        lf_client = None

    def _parse_next_question(text: str) -> str:
        """Heuristic to extract the next question from AI output.
        Looks for a line starting with 'Q:' or 'Next question:'; else returns empty.
        """
        if not text:
            return ''
        for line in (text.splitlines() or []):
            l = line.strip()
            if l.lower().startswith('q:'):
                return l[2:].strip()
            if l.lower().startswith('next question:'):
                return l.split(':', 1)[1].strip()
        return ''

    def nvidia_chat_completion(messages, model="openai/gpt-oss-20b", temperature=0.7, top_p=1, max_tokens=1024):
        """Call NVIDIA integrate API using SDK if available, else raw HTTPS as fallback.
        Returns assistant message content string, or raises Exception.
        """
        # SDK path
        if nv_client is not None:
            comp = nv_client.chat.completions.create(
                model=model,
                messages=messages,
                temperature=temperature,
                top_p=top_p,
                max_tokens=max_tokens,
                stream=False,
            )
            try:
                choice0 = comp.choices[0]
                msg = getattr(choice0, 'message', choice0.get('message') if isinstance(choice0, dict) else None)
                if msg is None:
                    # fallback to raw HTTP
                    raise ValueError('Empty message in SDK response')
                # message may be object or dict; content may be str or list of parts
                content = getattr(msg, 'content', None)
                if content is None and isinstance(msg, dict):
                    content = msg.get('content')
                if isinstance(content, list):
                    # join text segments if any
                    texts = []
                    for part in content:
                        if isinstance(part, dict) and part.get('type') == 'text' and isinstance(part.get('text'), str):
                            texts.append(part['text'])
                    joined = "\n".join(texts)
                    if joined.strip():
                        return joined
                    raise ValueError('Empty list content in SDK response')
                if isinstance(content, str):
                    if content.strip():
                        return content
                    raise ValueError('Empty string content in SDK response')
                # If content is not a string/list, force fallback
                raise ValueError('Unsupported content type in SDK response')
            except Exception:
                # fall through to raw HTTP fallback below
                pass

        # Raw HTTP fallback
        url = "https://integrate.api.nvidia.com/v1/chat/completions"
        payload = json.dumps({
            "model": model,
            "messages": messages,
            "temperature": temperature,
            "top_p": top_p,
            "max_tokens": max_tokens,
            "stream": False
        }).encode("utf-8")
        req = urllib.request.Request(url, data=payload, method="POST")
        req.add_header("Content-Type", "application/json")
        req.add_header("Authorization", f"Bearer {nv_api_key}")
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                # Try various shapes the API may return
                try:
                    return data.get("choices", [{}])[0].get("message", {}).get("content", "")
                except Exception:
                    pass
                try:
                    msg = data["choices"][0]["message"]
                    if isinstance(msg, dict) and isinstance(msg.get("content"), str):
                        return msg["content"]
                except Exception:
                    pass
                return ""
        except urllib.error.HTTPError as e:
            body = e.read().decode("utf-8", errors="ignore") if hasattr(e, 'read') else str(e)
            raise Exception(f"NVIDIA API error {e.code}: {body}")
        except Exception as e:
            raise

    def format_answer_readable(text: str) -> str:
        """Lightweight formatter to improve readability:
        - Ensure bullets appear on new lines instead of inline run-ons.
        - Insert a newline after bold headings when followed by a dash list.
        - Keep original newlines intact.
        """
        if not text:
            return text
        s = text
        try:
            import re
            # Newline after bold heading when followed by a dash
            s = re.sub(r"\*\*(.*?)\*\*\s*-\s", r"**\1**\n- ", s)
            # If there are long run-on lines with repeated bullets, break them
            if (" - " in s) and ("\n- " not in s):
                # Convert inline bullets to line bullets
                s = s.replace(" - ", "\n- ")
            # Add a blank line before a new bold heading that immediately follows text
            s = re.sub(r"([^\n])\s*(\*\*[^\n]*\*\*)", r"\1\n\n\2", s)
            return s
        except Exception:
            return text

    def extract_text(file_storage):
        filename = file_storage.filename or ''
        stream = file_storage.stream
        if filename.lower().endswith('.pdf'):
            try:
                reader = PyPDF2.PdfReader(stream)
                texts = []
                for page in reader.pages:
                    try:
                        t = page.extract_text() or ''
                        if t:
                            texts.append(t)
                    except Exception:
                        continue
                return '\n'.join(texts)
            except Exception:
                return ''
        elif filename.lower().endswith('.docx'):
            try:
                # python-docx expects a file-like path or stream-like object
                data = stream.read()
                f = io.BytesIO(data)
                document = docx.Document(f)
                return '\n'.join(p.text for p in document.paragraphs if p.text)
            except Exception:
                return ''
        elif filename.lower().endswith('.txt'):
            try:
                data = stream.read()
                return data.decode('utf-8', errors='ignore')
            except Exception:
                return ''
        else:
            return ''

    def summarize_text_if_needed(text: str) -> str:
        """Summarize long text into a compact study brief to be used as system prompt.
        If NVIDIA client is unavailable or text is short, return a trimmed version.
        """
        text = (text or '').strip()
        if not text:
            return ''
        # If no NV client or text already short, return first ~2000 chars
        if (nv_client is None) or len(text) < 1200:
            return text[:2000]
        try:
            prompt = (
                "Summarize the following document into a compact study brief (<= 250 words). "
                "Use crisp bullets and preserve key facts, formulas, definitions, and entities. "
                "Avoid fluff.\n\nDocument:\n" + text[:15000]
            )
            summary = nvidia_chat_completion(
                model="openai/gpt-oss-20b",
                messages=[{"role": "user", "content": prompt}],
                temperature=0.3,
                top_p=1,
                max_tokens=600,
            ).strip()
            return summary or text[:2000]
        except Exception:
            # Fallback to trimmed text
            return text[:2000]

    @app.route('/analyze_resume', methods=['POST'])
    def analyze_resume():
        if 'file' not in request.files:
            return jsonify({'error': 'file is required'}), 400
        uploaded_file = request.files['file']
        system_prompt = request.form.get('systemPrompt', '').strip()
        target_role = request.form.get('targetRole', '').strip()
        job_description = request.form.get('jobDescription', '').strip()

        text = extract_text(uploaded_file)
        if not text:
            return jsonify({'error': 'Could not extract text from file.'}), 400

        default_instruction = (
            "You are an expert ATS and hiring reviewer. Score the resume against the target role and job description using this rubric (0-100 total):\n"
            "- ats_match (0-20): coverage of mandatory keywords and responsibilities from the JD.\n"
            "- skills (0-20): coverage of core technical/role-specific skills for the target role.\n"
            "- experience (0-20): relevance and depth of prior roles/projects to the JD.\n"
            "- education (0-20): degrees, certifications relevant to the JD.\n"
            "- clarity (0-20): formatting, structure, quantification, and clarity.\n\n"
            "Return STRICT JSON with keys: score (0-100), subscores {ats_match, skills, experience, education, clarity}, "
            "skill_gaps (array of missing or weak skills/keywords ranked), suggested_companies (array), notes (short string). "
            "No markdown, no extra text."
        )
        instruction = system_prompt or default_instruction

        full_prompt = f"""
{instruction}

Target Role: {target_role or 'N/A'}
Job Description:\n{job_description or 'N/A'}

Resume Text:\n{text}
"""

    # (Heuristic baseline removed: scoring now requires AI model output only)

        # Require AI model: if not configured, return error
        if not google_model:
            return jsonify({'error': 'AI model not configured. Ensure google-generativeai is installed and set GOOGLE_API_KEY.'}), 503

        try:
            response = google_model.generate_content(full_prompt)
            # Some SDKs put text under .text, some under .candidates; normalize
            result_text = getattr(response, 'text', None)
            if not result_text and hasattr(response, 'candidates'):
                # Try candidates aggregation
                try:
                    parts = []
                    for c in response.candidates:
                        ct = getattr(c, 'content', None)
                        if ct and hasattr(ct, 'parts'):
                            for p in ct.parts:
                                if hasattr(p, 'text') and p.text:
                                    parts.append(p.text)
                    result_text = '\n'.join(parts) if parts else None
                except Exception:
                    result_text = None

            # Attempt to parse JSON
            import json
            parsed = None
            if result_text:
                # Extract JSON block if there's extra text
                try:
                    # naive parse
                    parsed = json.loads(result_text)
                except Exception:
                    # try to find first/last braces
                    try:
                        start = result_text.find('{')
                        end = result_text.rfind('}')
                        if start != -1 and end != -1 and end > start:
                            parsed = json.loads(result_text[start:end+1])
                    except Exception:
                        parsed = None

            if isinstance(parsed, dict):
                return jsonify(parsed)
            else:
                # Return raw AI result text if parsing failed; no local scoring
                return jsonify({'result': result_text or ''})
        except Exception as e:
            return jsonify({'error': str(e)}), 500

    # Lost & Found UI page
    @app.route('/lostfound', methods=['GET'])
    def lostfound_page():
        if os.path.exists(os.path.join(app.static_folder, 'lostfound.html')):
            return send_from_directory(app.static_folder, 'lostfound.html')
        return jsonify({'error': 'lostfound.html not found'}), 404

    # Lost & Found video analysis endpoint
    # Expects: multipart form with 'file' (video/*) and 'query' (text describing the object)
    # Returns: { result: <text location/description> }
    @app.route('/lostfound/analyze', methods=['POST'])
    def lostfound_analyze():
        if lf_client is None:
            return jsonify({'error': 'Lost & Found AI not configured'}), 503

        if 'file' not in request.files:
            return jsonify({'error': 'Video file is required'}), 400
        query = (request.form.get('query') or '').strip()
        if not query:
            return jsonify({'error': 'Describe the object to find'}), 400

        file = request.files['file']
        try:
            data = file.read()
            from google.genai import types as gtypes

            model = "gemini-2.5-flash"
            contents = [
                gtypes.Content(
                    role="user",
                    parts=[
                        gtypes.Part.from_text(text=(
                            "You're a video analysis assistant. Given the user's description of an object, identify whether and where it appears in the uploaded video. "
                            "Respond with concise plain text indicating timestamps and brief positional hints (e.g., 'around 00:12 near the left table').\n\n"
                            f"Object description: {query}"
                        )),
                        gtypes.Part.from_bytes(mime_type=file.mimetype or 'application/octet-stream', data=data),
                    ],
                ),
            ]

            # Stream response and aggregate text
            result_text = []
            for chunk in lf_client.models.generate_content_stream(
                model=model,
                contents=contents,
            ):
                t = getattr(chunk, 'text', '')
                if isinstance(t, str) and t:
                    result_text.append(t)
            final_text = ''.join(result_text).strip()
            if not final_text:
                final_text = 'No clear match found in the video.'
            return jsonify({'result': final_text})
        except Exception as e:
            return jsonify({'error': str(e)}), 500

    @app.route('/assistant_query', methods=['POST'])
    def assistant_query():
        """AI Assistant endpoint (separate from Resume Analyzer).
        - Accepts optional file upload (pdf/docx/txt) and a question.
        - Summarizes file content to a compact system prompt.
        - Uses NVIDIA OpenAI-compatible API for responses.
        - Returns { answer, systemPrompt } so the client can reuse the prompt for follow-up questions.
        """
        question = (request.form.get('question') or '').strip()
        system_prompt_in = (request.form.get('systemPrompt') or '').strip()
        file_text = ""

        # Extract text if file uploaded
        if 'file' in request.files:
            uploaded_file = request.files['file']
            file_text = extract_text(uploaded_file)

        if not question and not file_text and not system_prompt_in:
            return jsonify({'error': 'Provide a question or a file or a systemPrompt'}), 400

        # Build/derive system prompt
        derived_system_prompt = system_prompt_in
        if not derived_system_prompt and file_text:
            condensed = summarize_text_if_needed(file_text)
            derived_system_prompt = (
                "You are a helpful AI study assistant.\n" 
                "Condensed context from uploaded notes/resume (use as knowledge base; do not hallucinate beyond it unless obvious general knowledge):\n"
                f"{condensed}\n\n"
                "Instructions: Answer clearly and concisely, in short paragraphs or bullets. If information is missing, say so."
            )

        # Compose messages for chat
        messages = []
        if derived_system_prompt:
            messages.append({"role": "system", "content": derived_system_prompt})
        if file_text and not system_prompt_in:
            # Add a brief notice the file was processed (optional; content lives in system)
            messages.append({"role": "user", "content": "A file was uploaded and summarized. Please answer the next question using that context."})
        if question:
            messages.append({"role": "user", "content": question})
        else:
            # If no question, return just the prepared system prompt so client can store it
            return jsonify({
                'answer': 'Context prepared. You can now ask questions.',
                'systemPrompt': derived_system_prompt
            })

        try:
            answer = nvidia_chat_completion(
                model="openai/gpt-oss-20b",
                messages=messages,
                temperature=0.7,
                top_p=1,
                max_tokens=1024,
            )
            answer = format_answer_readable(answer)
            return jsonify({'answer': answer, 'systemPrompt': derived_system_prompt})
        except Exception as e:
            return jsonify({'error': str(e)}), 500

    # Interactive Quiz: start
    @app.route('/quiz_start', methods=['POST'])
    def quiz_start():
        topic = (request.form.get('topic') or '').strip()
        test_type = (request.form.get('testType') or 'mcq').lower()
        try:
            max_q = int(request.form.get('maxQuestions') or 10)
        except Exception:
            max_q = 10

        # Optional file
        file_text = ''
        if 'file' in request.files:
            try:
                file_text = extract_text(request.files['file'])
            except Exception:
                file_text = ''

        if not topic and not file_text:
            return jsonify({'error': 'Provide a topic or upload a file.'}), 400

        context = summarize_text_if_needed(file_text) if file_text else topic

        sid = _new_session_id()
        quiz_sessions[sid] = {
            'context': context,
            'test_type': test_type,
            'asked': [],
            'count': 0,
            'max': max_q,
            'last_question': ''
        }

        system_msg = (
            "You are a ruthless exam setter. Ask one extremely difficult question at a time."
            " Do NOT reveal the answer. Include a recommended time as 'Time: <seconds> sec'."
            " The domain/context is provided; stay within it."
        )
        user_msg = (
            f"Context: \n{context}\n\n"
            f"Question style: {test_type.upper()}.\n"
            "Start the quiz by asking the first question only.\n"
            "Format: First any brief setup if needed (one line), then on a new line 'Q: <question>'.\n"
            "Add a final line: 'Time: <seconds> sec' (120-600)."
        )
        try:
            out = nvidia_chat_completion(
                model="openai/gpt-oss-20b",
                messages=[
                    {"role": "system", "content": system_msg},
                    {"role": "user", "content": user_msg},
                ],
                temperature=0.5,
                top_p=0.9,
                max_tokens=800,
            )
            q = _parse_next_question(out)
            if q:
                quiz_sessions[sid]['last_question'] = q
                quiz_sessions[sid]['asked'].append(q)
                quiz_sessions[sid]['count'] = 1
            return jsonify({'sessionId': sid, 'message': out})
        except Exception as e:
            return jsonify({'error': str(e)}), 500

    # Interactive Quiz: answer + next
    @app.route('/quiz_answer', methods=['POST'])
    def quiz_answer():
        sid = (request.form.get('sessionId') or '').strip()
        user_answer = (request.form.get('answer') or '').strip()
        if not sid or sid not in quiz_sessions:
            return jsonify({'error': 'Invalid or expired sessionId'}), 400
        if not user_answer:
            return jsonify({'error': 'Answer is required'}), 400

        sess = quiz_sessions[sid]
        context = sess['context']
        test_type = sess['test_type']
        asked = sess['asked']
        count = sess['count']
        max_q = sess['max']

        # If max reached, end
        if count >= max_q:
            return jsonify({'sessionId': sid, 'message': 'Quiz completed.'})

        system_msg = (
            "You are a strict examiner. First, grade the user's answer to the previous question on a scale of 0 to 10,"
            " with one short line of feedback. Then ask the next, harder or closely-related question."
            " Do NOT repeat any previous questions. Do NOT reveal solutions."
            " Always include a final line 'Time: <seconds> sec' (120-600)."
        )
        avoid_block = "\n".join(f"- {q}" for q in asked) if asked else "(none)"
        prev_q = sess['last_question']
        user_msg = (
            f"Context: \n{context}\n\n"
            f"Previous question: {prev_q}\n"
            f"User answer: {user_answer}\n\n"
            f"Previously asked (avoid repeating):\n{avoid_block}\n\n"
            f"Question style: {test_type.upper()}.\n"
            "Respond with two parts:\n"
            "1) 'Score: <x>/10 - <one-line feedback>'\n"
            "2) Next question. Put it on a line starting with 'Q: ' and end your message with a line 'Time: <seconds> sec'."
        )
        try:
            out = nvidia_chat_completion(
                model="openai/gpt-oss-20b",
                messages=[
                    {"role": "system", "content": system_msg},
                    {"role": "user", "content": user_msg},
                ],
                temperature=0.5,
                top_p=0.9,
                max_tokens=900,
            )
            q = _parse_next_question(out)
            if q and q not in asked:
                asked.append(q)
                sess['last_question'] = q
                sess['count'] = count + 1
            else:
                # If model failed to provide a new question, keep count same but return what it said
                pass
            return jsonify({'sessionId': sid, 'message': out})
        except Exception as e:
            return jsonify({'error': str(e)}), 500

    # Friendly routes for static pages
    @app.route('/', methods=['GET'])
    def root_page():
        # Prefer home.html, else resume.html, else 404
        if os.path.exists(os.path.join(app.static_folder, 'home.html')):
            return send_from_directory(app.static_folder, 'home.html')
        if os.path.exists(os.path.join(app.static_folder, 'resume.html')):
            return send_from_directory(app.static_folder, 'resume.html')
        return jsonify({'error': 'No entry page found'}), 404

    @app.route('/resume', methods=['GET'])
    def resume_page():
        if os.path.exists(os.path.join(app.static_folder, 'resume.html')):
            return send_from_directory(app.static_folder, 'resume.html')
        return jsonify({'error': 'resume.html not found'}), 404

    # test_generator integration disabled; frontend shows a simulated error

    @app.route('/test_generator')
    def test_generator_page():
        return send_from_directory('.', 'test_generator.html')

    @app.route('/generate_test', methods=['POST'])
    def generate_test_route():
        # Always return a simulated daily token error; no backend calls
        return jsonify({'error': 'Daily token limit exceeded. Please try again tomorrow.'}), 429

    # AI Interviewer UI page
    @app.route('/interviewer')
    def interviewer_page():
        return send_from_directory('.', 'interview.html')

    # Start interview
    @app.route('/interview_start', methods=['POST'])
    def interview_start():
        role = (request.form.get('role') or '').strip()
        seniority = (request.form.get('seniority') or '').strip()
        job_description = (request.form.get('jobDescription') or '').strip()
        try:
            max_q = int(request.form.get('maxQuestions') or 8)
        except Exception:
            max_q = 8

        # Optional resume upload
        resume_text = ''
        if 'file' in request.files:
            try:
                resume_text = extract_text(request.files['file'])
            except Exception:
                resume_text = ''

        if not role and not job_description and not resume_text:
            return jsonify({'error': 'Provide a role or job description or upload a resume.'}), 400

        context_blocks = []
        if role:
            context_blocks.append(f"Target Role: {role}")
        if seniority:
            context_blocks.append(f"Seniority: {seniority}")
        if job_description:
            context_blocks.append("Job Description:\n" + job_description)
        if resume_text:
            brief = summarize_text_if_needed(resume_text)
            context_blocks.append("Candidate Resume (condensed):\n" + brief)
        context = "\n\n".join(context_blocks).strip()

        sid = _new_session_id()
        interview_sessions[sid] = {
            'context': context,
            'asked': [],
            'count': 0,
            'max': max_q,
            'last_question': ''
        }

        system_msg = (
            "You are a neutral, professional technical interviewer. Ask one high-signal interview question at a time. "
            "Use concise, direct wording. No greetings, small talk, or pleasantries. Do not use words like 'please' or compliments. "
            "Vary between behavioral, system design, problem-solving, and role-specific technical topics as appropriate. "
            "Do NOT reveal answers. Always end with a line 'Time: <seconds> sec' (60-180)."
        )
        user_msg = (
            f"Interview Context:\n{context}\n\n"
            "Start the interview with the first question only."
        )

        try:
            out = nvidia_chat_completion(
                model="openai/gpt-oss-20b",
                messages=[
                    {"role": "system", "content": system_msg},
                    {"role": "user", "content": user_msg},
                ],
                temperature=0.3,
                top_p=0.9,
                max_tokens=700,
            )
            # Extract question line if possible
            q = _parse_next_question(out)
            if q:
                interview_sessions[sid]['last_question'] = q
                interview_sessions[sid]['asked'].append(q)
                interview_sessions[sid]['count'] = 1
            return jsonify({'sessionId': sid, 'message': out})
        except Exception as e:
            return jsonify({'error': str(e)}), 500

    # Interview: answer + next
    @app.route('/interview_answer', methods=['POST'])
    def interview_answer():
        sid = (request.form.get('sessionId') or '').strip()
        user_answer = (request.form.get('answer') or '').strip()
        if not sid or sid not in interview_sessions:
            return jsonify({'error': 'Invalid or expired sessionId'}), 400
        if not user_answer:
            return jsonify({'error': 'Answer is required'}), 400

        sess = interview_sessions[sid]
        context = sess['context']
        asked = sess['asked']
        count = sess['count']
        max_q = sess['max']

        if count >= max_q:
            return jsonify({'sessionId': sid, 'message': 'Interview completed.'})

        avoid_block = "\n".join(f"- {q}" for q in asked) if asked else "(none)"
        prev_q = sess['last_question']
        system_msg = (
            "You are a neutral interviewer continuing the session. First give a brief, direct assessment of the previous answer in one line "
            "(no praise, no apologies). Then ask the next question. No greetings, small talk, or compliments. Do NOT reveal solutions. "
            "Always end with 'Time: <seconds> sec' (60-180)."
        )
        user_msg = (
            f"Interview Context:\n{context}\n\n"
            f"Previous question: {prev_q}\n"
            f"Candidate answer: {user_answer}\n\n"
            f"Previously asked (avoid repeating):\n{avoid_block}\n\n"
            "Continue the interview with the next question only."
        )

        try:
            out = nvidia_chat_completion(
                model="openai/gpt-oss-20b",
                messages=[
                    {"role": "system", "content": system_msg},
                    {"role": "user", "content": user_msg},
                ],
                temperature=0.3,
                top_p=0.9,
                max_tokens=800,
            )
            q = _parse_next_question(out)
            if q and q not in asked:
                asked.append(q)
                sess['last_question'] = q
                sess['count'] = count + 1
            return jsonify({'sessionId': sid, 'message': out})
        except Exception as e:
            return jsonify({'error': str(e)}), 500

    return app


if __name__ == '__main__':
    app = create_app()
    port = int(os.environ.get('PORT', 8000))
    app.run(host='0.0.0.0', port=port, debug=True)
