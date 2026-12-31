# Market Risk Telemetry (Stock27)

A full-stack multi-market risk monitoring and incident telemetry platform tracking **Crypto (24/7)** and **Indian Equities (NSE/BSE)** with live IST market-hour awareness, automated rule evaluation, detection latency telemetry, and **Gemini AI incident analysis** backed by a deterministic Python fallback.

## Features

- **Multi-Market Overview & IST Market Hours:** Tracks Crypto (`BTCUSDT`, `ETHUSDT`, `SOLUSDT`) via Binance with a Yahoo Finance (`yfinance`) fallback, alongside Indian equities (`^NSEI`, `RELIANCE.NS`, `TCS.NS`, `INFY.NS`). Automatically detects NSE/BSE market hours (Mon–Fri, 9:15 AM – 3:30 PM IST) and retains the last closing price when markets are closed.
- **Fault-Tolerant AI Analysis:** Uses the Gemini API to generate concise incident summaries and explicitly tracks `analysis_source` (`AI` vs. `FALLBACK`) so the pipeline remains resilient when an LLM call times out or fails.
- **Risk Rule Engine:** Create and delete real-time threshold rules (`PRICE_ABOVE`, `PRICE_BELOW`) persisted in Supabase PostgreSQL.
- **Incident Management & Telemetry:** Measures end-to-end `detection_latency_ms` visualized with Recharts, supports status transitions (`OPEN`, `ACKNOWLEDGED`, `RESOLVED`), and presents full incident details inside a blurred glassmorphism modal.
- **Interactive UI:** Built with Next.js, Tailwind CSS, Framer Motion (scrolling ticker tape, animated market tabs, toast notifications), and Lucide icons.

## Tech Stack

- **Backend:** Python, FastAPI, Pydantic, PostgreSQL (Supabase), `httpx`, `yfinance`, Gemini API
- **Frontend:** Next.js, TypeScript, Tailwind CSS, Framer Motion, Recharts, Lucide React

## API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/health` | Health check |
| `GET` | `/market/overview` | Live/last-close Crypto & NSE quotes with IST market status |
| `POST` | `/market/check` | Evaluates active risk rules and triggers incidents |
| `GET` | `/alerts/rules` | List active risk rules |
| `POST` | `/alerts/rules` | Create a new risk rule |
| `DELETE` | `/alerts/rules/{rule_id}` | Delete a risk rule |
| `GET` | `/incidents` | List logged incidents and AI summaries |
| `PATCH` | `/incidents/{incident_id}` | Update incident status (`OPEN`, `ACKNOWLEDGED`, `RESOLVED`) |

## Local Setup

### 1. Backend (FastAPI)

```bash
cd backend
python -m venv venv
# Windows PowerShell
.\venv\Scripts\Activate.ps1
# macOS/Linux
source venv/bin/activate

pip install -r requirements.txt
uvicorn app.main:app --reload
```

Configure `backend/.env` with your Supabase PostgreSQL connection URL and Gemini API key. Swagger docs are available at `http://localhost:8000/docs`.

### 2. Frontend (Next.js)

```bash
cd frontend
npm install
npm run dev
```

Optionally set `NEXT_PUBLIC_API_URL` in `frontend/.env.local` (defaults to `http://localhost:8000`). Open `http://localhost:3000` in your browser.
