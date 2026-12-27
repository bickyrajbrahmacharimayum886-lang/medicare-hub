# MediCare Hub

A full-stack connected clinic mini-project built with **React**, **Express 5**, and **SQLite**. It links three modules through one shared patient record:

1. **Lab Report Analyzer** — upload a text-based PDF (or paste text) and get up to **55 common adult lab tests** explained in plain English using a rule-based engine (with an optional Gemini summary hook).
2. **Patient Vitals & Alerts Monitoring** — live dashboard for doctors displaying **simulated** vital signs, configurable alert thresholds, automatic warning/critical alerts, and patient history with private doctor notes.
3. **Smart Queue Management** — visit booking with keyword-based urgent triage, automatic escalation to `critical` when a critical vital alert fires, doctor assignment, estimated wait times, and server-side privacy masking for patients.

> **Disclaimer:** This is a college mini-project for educational demonstration only. Vital signs are **simulated** (not from real medical devices), and lab report explanations use general adult reference ranges and are **not medical advice**.

---

## Features

- **Real Authentication & Role-Based Access Control (RBAC)**
  - Patients register freely and automatically receive a linked patient record.
  - Doctors register using a secret `DOCTOR_SIGNUP_CODE` from `server/.env` (compared in constant time).
  - Passwords hashed with `bcryptjs` (min 8 chars). Sessions stored in `httpOnly`, `SameSite=Lax` JWT cookies.
  - Every API route enforces `requireAuth` and role/ownership checks on the server.
- **Patient Portal (`/my-health`)**
  - View own latest vitals (clearly labeled *simulated*), own queue position & wait time, assigned doctor, own alerts, and past lab reports with plain-language explanations.
  - Inline **Book a visit** form.
- **Doctor Portal (`/dashboard`, `/patients/:id`, `/queue`)**
  - Monitor all patients live (polls every 3 seconds), acknowledge alerts, trigger demo emergency spikes, and edit alert thresholds in a settings panel.
  - Open any patient's full history to add/view/delete private **doctor notes**, upload reports directly for that patient, and review past reports & alerts.
  - Assign doctors to queue entries and move visits through `waiting → in-consult → done`.
- **55-Test Rule-Based Report Engine**
  - Covers CBC, Inflammation, Blood Sugar & HbA1c, Lipid Profile, Kidney, Liver, Thyroid, Electrolytes, Vitamins & Iron.
  - Handles messy `pdf-parse` text (missing spaces, next-line values, pipe tables, dot leaders, decimal commas, ignored reference ranges, unit conversions, and sex-specific ranges).
  - Optional `GEMINI_API_KEY` enhances summaries when provided; silently falls back to rules when absent.

---

## Tech Stack

| Layer | Technologies |
|---|---|
| Frontend | React 19, Vite 8, Tailwind CSS v4 (`@tailwindcss/vite`), React Router 7, Axios, Recharts, Framer Motion |
| Backend | Node.js (v22, ES Modules), Express 5.3, SQLite (`better-sqlite3`, WAL mode), `multer`, `pdf-parse` 1.1.1 |
| Security | `bcryptjs`, `jsonwebtoken`, `cookie-parser`, `helmet`, `express-rate-limit`, `crypto.timingSafeEqual`, `dotenv` |

---

## Architecture Diagram

```mermaid
flowchart LR
  subgraph Client["React + Vite Client (localhost:5173)"]
    UI["Pages: Home, Auth, My Health, Reports, Dashboard, Patient History, Queue"]
    AC["AuthContext (restores via /api/auth/me)"]
    AX["Axios (withCredentials: true)"]
    UI --> AC
    UI --> AX
  end

  subgraph Proxy["Vite Dev Proxy"]
    VP["/api -> http://localhost:5000"]
  end

  subgraph Server["Express 5 API (localhost:5000)"]
    MW["helmet, cors, cookie-parser, requireAuth, requireRole"]
    AUTH["/api/auth (register, login, logout, me, doctors)"]
    REP["/api/reports (pdf-parse + 55-test engine)"]
    VIT["/api/vitals, /api/alerts, /api/thresholds (4s simulator)"]
    QUE["/api/queue (triage + privacy masking)"]
    NOTE["/api/notes (doctor-only clinical notes)"]
    MW --> AUTH
    MW --> REP
    MW --> VIT
    MW --> QUE
    MW --> NOTE
  end

  subgraph DB["SQLite (server/medicare.db)"]
    SQL["Tables: users, patients, reports, vitals, alerts, thresholds, queue, notes"]
  end

  AX --> VP --> MW
  AUTH --> SQL
  REP --> SQL
  VIT --> SQL
  QUE --> SQL
  NOTE --> SQL
  REP -.->|"Optional GEMINI_API_KEY"| GEM["Gemini API (fallback to rules)"]
```

---

## Database ER Diagram

```mermaid
erDiagram
  PATIENTS ||--o| USERS : "linked account"
  PATIENTS ||--o{ REPORTS : "has"
  PATIENTS ||--o{ VITALS : "has simulated"
  PATIENTS ||--o{ ALERTS : "triggers"
  PATIENTS ||--o{ QUEUE : "books"
  PATIENTS ||--o{ NOTES : "receives"
  USERS ||--o{ QUEUE : "assigned doctor"
  USERS ||--o{ NOTES : "authored by doctor"

  PATIENTS {
    int id PK
    text name
    int age
    text sex
    int reportFlag
    text riskLevel
  }
  USERS {
    int id PK
    text name
    text email UK
    text passwordHash
    text role
    int patientId FK
    text createdAt
  }
  REPORTS {
    int id PK
    int patientId FK
    text summary
    int abnormalCount
    text resultsJson
    text createdAt
  }
  VITALS {
    int id PK
    int patientId FK
    int heartRate
    int spo2
    int systolic
    int diastolic
    real temperature
    text status
    text timestamp
  }
  ALERTS {
    int id PK
    int patientId FK
    text metric
    real value
    real threshold
    text severity
    int acknowledged
    text createdAt
  }
  THRESHOLDS {
    text metric PK
    real min
    real max
  }
  QUEUE {
    int id PK
    int patientId FK
    int doctorId FK
    text patientName
    text reason
    text priority
    text status
    text bookedAt
  }
  NOTES {
    int id PK
    int patientId FK
    int doctorId FK
    text text
    text createdAt
  }
```

---

## Folder Structure

```text
medicare-hub/
├── API_CONTRACT.md
├── README.md
├── .gitignore
├── docs/
│   ├── CODE_WALKTHROUGH.md
│   └── VIVA_QA.md
├── client/
│   ├── vite.config.js
│   ├── index.html
│   └── src/
│       ├── main.jsx
│       ├── App.jsx
│       ├── AuthContext.jsx
│       ├── LiveBackground.jsx
│       ├── index.css
│       ├── components/
│       │   └── ProtectedRoute.jsx
│       └── pages/
│           ├── Home.jsx
│           ├── AuthPage.jsx
│           ├── PatientDashboard.jsx
│           ├── ReportAnalyzer.jsx
│           ├── Dashboard.jsx
│           ├── PatientHistory.jsx
│           └── Queue.jsx
└── server/
    ├── .env.example
    ├── package.json
    ├── index.js
    ├── db.js
    ├── auth.js
    ├── reports.js
    ├── vitals.js
    ├── queue.js
    ├── notes.js
    ├── middleware/
    │   └── auth.js
    ├── data/
    │   └── referenceRanges.js
    ├── services/
    │   ├── reportEngine.js
    │   └── reportSummaryProvider.js
    └── scripts/
        ├── seedDemo.js
        ├── resetDb.js
        └── testReportEngine.js
```

---

## Setup & Run (Windows PowerShell)

**Prerequisites:** Node.js v22 (or v18+), npm.

### 1. Install dependencies

```powershell
cd c:\Users\Asus\medicare-hub\server
npm install
cd c:\Users\Asus\medicare-hub\client
npm install
```

### 2. Configure environment variables

```powershell
cd c:\Users\Asus\medicare-hub\server
Copy-Item .env.example .env
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Open `server/.env` and set:
- `JWT_SECRET` — paste the random hex string generated above (minimum 16 characters).
- `DOCTOR_SIGNUP_CODE` — choose your own secret staff registration phrase.
- Leave `GEMINI_API_KEY` blank to run purely with the rule-based report engine.

### 3. (Optional) Seed demo accounts

```powershell
cd c:\Users\Asus\medicare-hub\server
npm run seed:demo
```

### 4. Run server and client in two separate terminals

**Terminal 1 (Backend API on port 5000):**
```powershell
cd c:\Users\Asus\medicare-hub\server
npm run dev
```

**Terminal 2 (Frontend Vite app on port 5173):**
```powershell
cd c:\Users\Asus\medicare-hub\client
npm run dev
```

Open `http://localhost:5173` in your browser.

### Helpful Server Scripts

```powershell
cd c:\Users\Asus\medicare-hub\server
npm run test:reports
npm run seed:demo
npm run reset-db
```

*(Stop the server before running `npm run reset-db` so SQLite does not hold a file lock on Windows.)*

### Single-Service Deployment (e.g. Render)

When `client/dist` exists, Express automatically serves the built React app and handles client-side routes using Express 5's `/{*splat}` wildcard fallback:

- **Build command:** `npm --prefix client install && npm --prefix client run build && npm --prefix server install` *(on Linux hosts like Render; on Windows run one command per line)*
- **Start command:** `npm --prefix server start`
- **Environment variables on Render:**
  - `NODE_ENV=production` (enables `Secure` flag on login cookies behind Render's HTTPS proxy)
  - `JWT_SECRET=<your-long-random-hex-secret>`
  - `DOCTOR_SIGNUP_CODE=<your-secret-doctor-code>`
  - *(Render automatically injects `PORT` and `RENDER_EXTERNAL_URL`.)*
- **Free-tier limits to know:**
  - Free services **sleep** after inactivity, so the first request can take 30–60 seconds to wake up.
  - Free disks are **ephemeral** — `server/medicare.db` resets whenever the service restarts or redeploys, so the server automatically re-seeds the demo doctor and demo patient accounts whenever the `users` table is empty.

---

## Environment Variables (`server/.env`)

| Variable | Required | Purpose |
|---|---|---|
| `PORT` | No | Express port (defaults to `5000`). |
| `JWT_SECRET` | **Yes** | Secret key for signing JWT cookies (min 16 chars). Never commit. |
| `DOCTOR_SIGNUP_CODE` | For doctor signup | Secret code verified in constant time when creating a doctor account. |
| `NODE_ENV` | No | `development` locally; `production` behind HTTPS (enables `Secure` cookie flag). |
| `CLIENT_ORIGIN` | No | Allowed CORS origin (defaults to `http://localhost:5173`). |
| `GEMINI_API_KEY` | No | Optional key for adding a friendly AI summary paragraph on top of rule results. |

---

## Demo Accounts (Demo Only)

Created by running `npm run seed:demo` inside `server/`. **Never use these in production.**

| Role | Email | Password |
|---|---|---|
| Doctor | `doctor@medicare.demo` | `Doctor@1234` |
| Patient | `patient@medicare.demo` | `Patient@1234` |

---

## API Overview

Full request/response examples are in [API_CONTRACT.md](./API_CONTRACT.md).

| Method & Path | Access | Description |
|---|---|---|
| `GET /api/health` | Public | Server liveness check |
| `GET /api/summary` | Public | Aggregate counts only (no personal data) |
| `POST /api/auth/register` | Public (rate-limited) | Register patient (free) or doctor (requires `doctorCode`) |
| `POST /api/auth/login` | Public (rate-limited) | Log in and receive httpOnly JWT cookie |
| `POST /api/auth/logout` | Public | Clear session cookie |
| `GET /api/auth/me` | Any logged-in | Restore current user session |
| `GET /api/auth/doctors` | Doctor only | Safe list of doctors for queue assignment |
| `GET /api/patients` | Doctor only | List all patients |
| `GET /api/patients/:id` | Doctor or owning Patient | View single patient record |
| `POST /api/reports/analyze` | Any logged-in | Analyze PDF or text (patients always save to own ID) |
| `GET /api/reports` | Doctor or owning Patient | List reports (`?patientId=` restricted for patients) |
| `GET /api/reports/:id/pdf` | Doctor or owning Patient | Download branded PDF summary of a saved report |
| `GET /api/vitals/latest` | Doctor only | Latest simulated vitals for all patients |
| `GET /api/vitals/me` | Patient | Own latest simulated vitals |
| `GET /api/vitals/:id/history` | Doctor or owning Patient | Vitals time series (capped at 200) |
| `POST /api/vitals/spike/:id` | Doctor only | Force critical demo spike for ~12 seconds |
| `GET /api/alerts` | Doctor only | All active alerts |
| `GET /api/alerts/patient/:id` | Doctor or owning Patient | Alert history for one patient |
| `POST /api/alerts/:id/acknowledge` | Doctor only | Acknowledge alert |
| `GET / PUT /api/thresholds` | Doctor only | Read or update vital alert thresholds |
| `GET /api/queue` | Any logged-in | Doctors see all; patients see own in full, others anonymized |
| `POST /api/queue/book` | Any logged-in | Book visit (patients always book for themselves) |
| `PATCH /api/queue/:id/status` | Doctor only | Move status (`waiting` / `in-consult` / `done`) |
| `PATCH /api/queue/:id/assign` | Doctor only | Assign or unassign a doctor |
| `GET / POST / DELETE /api/notes` | Doctor only | Internal clinical notes (only author can delete) |

---

## Security Notes

- **Never commit secrets or data files:** `.env`, `node_modules`, `*.db`, `*.db-wal`, and `*.db-shm` are git-ignored.
- **No password leaks:** `passwordHash` is hashed with `bcryptjs` (10 rounds) and excluded from every response.
- **Constant-time doctor code comparison:** both input and configured code are SHA-256 hashed before `crypto.timingSafeEqual` so neither value nor length leaks via timing.
- **httpOnly + SameSite=Lax JWT cookies:** stronger against XSS token theft than `localStorage`.
- **Generic login errors & rate limiting:** prevents account enumeration and slows brute-force attempts.
- **Server-side enforcement:** hiding buttons in React is only UX; every route verifies JWT, role, and ownership on the server.
- **Security headers:** `helmet()` sets protective HTTP headers automatically.
- **Safe uploads:** `multer` keeps PDFs in memory only, enforces a 10 MB limit, and filters for PDF files.

---

## Limitations

- **Simulated vitals:** Readings are generated mathematically every 4 seconds around per-patient baselines — not connected to physical IoT sensors.
- **Rule-based lab analyzer:** Regex parsing works well on text-based PDFs and pasted text, but **scanned image-only PDFs** require OCR (not included). General adult ranges do not replace clinician judgment or pediatric/pregnancy ranges.
- **Single-file SQLite database:** Ideal for local demos and small clinics, not multi-instance high-concurrency hospital deployments.
- **Polling instead of WebSockets:** The UI polls every 3–4 seconds for simplicity and reliability on local setups.

## Future Scope

- OCR support (e.g. Tesseract) for scanned paper lab report photos.
- Real IoT vitals ingestion via MQTT or WebSockets (instant push alerts).
- Appointment time slots, email/SMS reminders, and doctor schedules.
- Migration to PostgreSQL for multi-clinic cloud deployment.
- Full AI-assisted plain-language explanations with RAG over clinical guidelines (when an API key is configured).
- Downloadable PDF patient summary report.
