# 🛡️ AI Fake News Detector

An end-to-end media forensics and misinformation detection platform powered by **Google Gemini 4 Hydrogen (`gemini-4-hydrogen`)**, **FastAPI**, and **React**. It combines structured LLM reasoning with deterministic NLP linguistics, SSRF-safe article scraping, claim decomposition, named entity extraction, and bias telemetry.

![Status](https://img.shields.io/badge/Status-Active-10b981?style=flat-square)
![Model](https://img.shields.io/badge/Model-Gemini%204%20Hydrogen-38bdf8?style=flat-square)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688?style=flat-square)
![React](https://img.shields.io/badge/React-18.2-61DAFB?style=flat-square)

---

## 🌐 Live Demo

- **Frontend (Vercel):** [https://fake-news-detector-rho.vercel.app](https://fake-news-detector-rho.vercel.app/)

---

## ✨ Key Features

### Technical & Forensic Pipeline (Backend)
- **Gemini 4 Hydrogen Integration (`gemini-4-hydrogen`)**: Uses the official `google-genai` async SDK (with async `httpx` REST fallback) using your existing `GEMINI_API_KEY`, structured JSON output (`responseMimeType: "application/json"`), and tunable reasoning depth (`LOW` for fast mode, `HIGH` for deep mode).
- **Concurrent Execution**: For URL analyses, domain reputation evaluation and article claim/entity analysis execute concurrently via `asyncio.gather`.
- **Deterministic Linguistic Forensics**: Computes Flesch Reading Ease, lexical diversity (type-token ratio), average sentence length, quote/attribution count, numeric evidence density, ALL-CAPS ratio, sensationalism index, and objectivity score.
- **Categorized Trigger Detection**: Word-boundary regex detection across *Urgency*, *Sensationalism*, *Conspiracy Framing*, and *Anonymous Attribution*.
- **SSRF-Protected URL Scraper**: Validates public `http`/`https` schemes and blocks localhost, private, loopback, and cloud metadata (`169.254.169.254`) IPs before scraping HTML metadata (`author`, `publishedDate`, `canonicalUrl`, outbound citations).
- **Bounded LRU + TTL Cache**: Thread-safe `OrderedDict` cache (256 max entries, 24h TTL) keyed by SHA-256 of `(input_type, analysis_depth, content)` with hit-rate telemetry and `bypass_cache` support.
- **Observability & Automated Tests**: Middleware injects `X-Request-ID` and `X-Process-Time-Ms`; `/analyze` returns per-stage timing (`scrapeMs`, `forensicsMs`, `llmMs`, `totalMs`). Covered by `pytest` unit and API tests.

### Interactive Intelligence Workbench (Frontend)
- **Editorial Dark-Slate Dashboard**: SVG radial credibility gauge, political bias spectrum (`-100` to `+100`), sentiment polarity & tone badges, and multi-axis signal breakdown.
- **Claims & Named Entities (NER)**: Displays extracted factual claims (`Supported`, `Unverified`, `Disputed`, `Misleading`) with confidence meters and categorized entities (`Person`, `Organization`, `Location`, `Policy/Event`, `Statistic`).
- **Independent Cross-Reference Links**: Generates direct verification queries for Google Fact Check Explorer, Reuters, Associated Press, and Snopes.
- **Curated Sample Presets & History**: One-click samples (Sensationalist Clickbait, Objective Wire Report, Opinion/Framing), `localStorage` analysis history, Markdown report copy, and JSON export.

---

## 🏗️ Architecture

```text
React + Vite (Vercel)
   │  POST /api/analyze  (Vercel rewrite -> Oracle Cloud Nginx -> Uvicorn)
   ▼
FastAPI (backend/main.py)
   ├── Request ID + Latency Middleware
   ├── LRU + TTL SHA-256 Cache (backend/cache.py)
   ├── SSRF-Safe HTML Scraper & Deterministic NLP Forensics (backend/forensics.py)
   └── Async Gemini 4 Hydrogen Client (backend/gemini_client.py)
         ├── Domain Reputation Analysis
         └── Structured Claim, Entity, Bias & Sentiment Analysis
```

---

## 📦 Local Setup

### 1. Backend
```bash
cd backend
python -m venv venv
# Windows: venv\Scripts\activate
source venv/bin/activate

pip install -r requirements.txt
cp .env.example .env
# Add your GEMINI_API_KEY in .env (uses gemini-4-hydrogen by default)

uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

Run tests:
```bash
pytest -v backend/tests/test_api.py
```

### 2. Frontend
```bash
cd frontend
npm install
npm run dev
```

---

## 🔐 Environment Variables

### `backend/.env`
```ini
GEMINI_API_KEY=your_google_gemini_api_key
GEMINI_MODEL=gemini-4-hydrogen
GEMINI_THINKING_LEVEL=LOW
```

### `frontend/.env` (optional)
```ini
VITE_API_URL=http://localhost:8000
```
*(In production builds on Vercel, requests default to `/api` and proxy via `frontend/vercel.json`.)*

---

## 👨‍💻 Author

**Mohit Kumar Singh**
- GitHub: [@takladuck](https://github.com/takladuck)
- LinkedIn: [linkedin.com/in/mohittdg](https://linkedin.com/in/mohittdg)
