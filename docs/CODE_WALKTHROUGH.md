# MediCare Hub — Code Walkthrough (Viva Study Guide)

This guide explains **every single file** in plain English: what it does, why it exists, and the key ideas an examiner might ask about.

---

## Root Files

- **`.gitignore`**: Tells Git never to track `node_modules`, `.env`, `*.db`, `*.db-wal`, or `*.db-shm`. This keeps secrets and local database files out of GitHub.
- **`README.md`**: Complete project overview, architecture & ER diagrams, Windows PowerShell setup steps, environment variables, demo credentials, API table, security notes, limitations, and future scope.
- **`API_CONTRACT.md`**: The agreed specification of every REST endpoint — URL, HTTP method, auth rules, request body, and JSON response.

---

## Backend (`server/`)

The backend is a **Node.js + Express 5** API using ES Modules (`"type": "module"`).

### `server/.env.example`
Template listing every environment variable (`PORT`, `JWT_SECRET`, `DOCTOR_SIGNUP_CODE`, `NODE_ENV`, `CLIENT_ORIGIN`, optional `GEMINI_API_KEY`). You copy this to `server/.env` and fill in your own secrets locally.

### `server/db.js`
Sets up the **SQLite** database (`server/medicare.db`) using `better-sqlite3`.
- Uses `fileURLToPath(import.meta.url)` so `medicare.db` always lives inside `server/` regardless of which directory you run `node` from.
- Enables **WAL mode** (`journal_mode = WAL`) so reads and writes stay fast and smooth while the vitals simulator ticks every 4 seconds.
- Enables **foreign keys** (`foreign_keys = ON`).
- Creates 8 tables: `patients`, `users`, `reports`, `vitals`, `alerts`, `thresholds`, `queue`, `notes`.
- Includes an `ensureColumn()` helper so older databases automatically get new columns (`patients.sex`, `queue.doctorId`) without crashing.
- Seeds 6 sample patients, 3 queue entries, and default thresholds **only when empty**.

### `server/index.js`
The entry point of the backend server.
- Loads `dotenv/config` on line 1 so `process.env` is ready before any module runs.
- Fails fast on startup if `JWT_SECRET` is missing or shorter than 16 characters.
- Applies security & parsing middleware: `helmet()` (security headers), `cors({ origin, credentials: true })`, `express.json({ limit: "1mb" })`, and `cookieParser()`.
- Defines two public endpoints: `GET /api/health` and `GET /api/summary` (counts only — no names or private data).
- Protects `GET /api/patients` (doctor-only) and `GET /api/patients/:id` (doctor or owning patient).
- Mounts all feature routers (`/api/auth`, `/api/reports`, `/api/vitals`, `/api/alerts`, `/api/thresholds`, `/api/queue`, `/api/notes`).
- Adds a JSON 404 handler for unknown `/api` routes and a global error handler that never leaks stack traces.

### `server/middleware/auth.js`
Reusable authentication and authorization helpers:
- **`signAuthToken(user)`**: Creates a signed JWT containing only `{ sub, role, patientId }` valid for 7 days.
- **`setAuthCookie` / `clearAuthCookie`**: Stores the JWT in an **`httpOnly`, `SameSite=Lax` cookie** named `medicare_token` (so JavaScript cannot steal it via XSS). `secure` turns on automatically when `NODE_ENV === "production"`.
- **`requireAuth`**: Reads the cookie, verifies the JWT signature, loads the user row from SQLite (never selecting `passwordHash`), attaches `req.user`, or returns `401`.
- **`requireRole(...roles)`**: Checks `req.user.role` and returns `403 Forbidden` if unauthorized.

### `server/auth.js`
Handles `/api/auth`:
- **`POST /register`**: Rate-limited. Validates name, email, password (min 8 chars).
  - For **patients**: creates both a `patients` row and a linked `users` row inside a **SQLite transaction** (all-or-nothing), then immediately generates one initial simulated vital reading so `/my-health` isn't empty.
  - For **doctors**: checks `doctorCode` against `process.env.DOCTOR_SIGNUP_CODE` using SHA-256 + `crypto.timingSafeEqual` (constant-time comparison prevents timing attacks and never leaks code length).
- **`POST /login`**: Rate-limited. Compares password with `bcryptjs.compare`. Always returns the generic error `"Invalid email or password."` for both wrong email and wrong password.
- **`POST /logout`**: Clears the session cookie.
- **`GET /me`**: Returns the currently logged-in user (used by React on refresh).
- **`GET /doctors`**: Doctor-only list of doctors (`id`, `name`, `email`) for queue assignment.

### `server/data/referenceRanges.js`
The knowledge base for the **55 common adult lab tests** across 8 categories (CBC, Inflammation, Blood Sugar, Lipid Profile, Kidney, Liver, Thyroid, Electrolytes, Vitamins & Iron).
Each entry stores: `id`, `name`, `category`, `unit`, `aliases`, `range` (with optional `male` and `female` bounds), optional `criticalLow`/`criticalHigh`, optional `scale`/`conversions`, and plain-language `info`, `low`, and `high` explanations.

### `server/services/reportEngine.js`
The rule-based lab report parser (`analyzeReportText(rawText, { sex })`).
- Flattens and sorts **all `(test, alias)` pairs globally by alias length descending** so specific names (`LDL Cholesterol`, `Direct Bilirubin`, `Free T3`, `Non-HDL Cholesterol`) always match before generic ones (`Cholesterol`, `Bilirubin`, `T3`, `HDL`).
- Tracks `claimedSpans` so no label or number is ever counted twice.
- Allows optional whitespace between words (solves the `pdf-parse` quirk `"FastingGlucose182mg/dL"`).
- Scans up to 90 characters after the matched label, handles next-line values, pipe tables, dot leaders, and **decimal commas** (`10,2`), and skips numbers that look like reference ranges (`12.0 - 15.5`, `< 200`, `(13.5-17.5)`).
- Normalizes units (`mmol/L`, `umol/L`, `g/L`, `nmol/L`, `pmol/L`, `lakh`, `K/uL`).
- Applies sex-specific reference ranges when the patient's `sex` is `male` or `female`.

### `server/services/reportSummaryProvider.js`
Pluggable summary layer on top of the rule results:
- Builds the deterministic rule-based summary (`buildRuleSummary`).
- If `GEMINI_API_KEY` is configured, optionally calls Gemini Flash REST API (with a 6-second timeout) to produce a short `friendlyOverview`.
- If there is no key or the request fails, silently falls back to pure rules.

### `server/reports.js`
Routes for `/api/reports`:
- Uses `multer` with memory storage, 10 MB cap, and PDF-only filter.
- `pdf-parse` (pinned at `1.1.1`) extracts text from uploaded PDFs.
- **Patients** are strictly bound to their own `patientId` (ignoring any ID sent in the request body). **Doctors** can pick a patient.
- Saves the report to SQLite, flags `patients.reportFlag = 1` and raises `riskLevel` from `'normal'` to `'watch'` when abnormal values are found.
- Always keeps `"mode": "rules"` and includes the medical disclaimer.

### `server/vitals.js`
Manages the simulated vitals generator plus `/api/vitals`, `/api/alerts`, and `/api/thresholds`:
- Every 4 seconds, `tick()` updates vitals for every patient using a random walk around per-patient baselines (or a dangerous spike for ~12 s if a doctor clicked **Simulate emergency**).
- Exports `generateReadingForPatient(patientId)` so newly registered patients get data right away.
- Evaluates readings against the `thresholds` table, creates/upgrades `alerts`, and **escalates** critical patients (`patients.riskLevel = 'critical'` and waiting queue entries → `priority = 'critical'`).
- Trims old vitals rows to keep the database small.
- Enforces route order (`/latest` and `/me` BEFORE `/:patientId/history`).
- Validates `PUT /api/thresholds` so only known metrics, valid numbers, and `min < max` are saved.

### `server/queue.js`
Handles `/api/queue`:
- Rule-based urgent triage checks keywords (`chest pain`, `breath`, `bleeding`, etc.) or `patients.riskLevel === 'critical'`.
- Orders entries: `in-consult` first, then `critical > urgent > normal`, then FIFO (`id`).
- Computes `estimatedWaitMinutes = patients ahead × 10`.
- **Server-side privacy masking**: when a patient calls `GET /api/queue`, the server strips `patientName`, `reason`, `patientId`, and `doctorName` from every other entry *before* returning JSON.
- Includes `PATCH /api/queue/:id/assign` (doctor-only) to assign a doctor.

### `server/notes.js`
Handles `/api/notes` (**doctor-only**):
- Doctors can list notes for a patient (`GET /api/notes?patientId=`) and add notes (`POST /api/notes`).
- Only the doctor who authored a note can delete it (`DELETE /api/notes/:id` returns `403` otherwise).

### `server/scripts/`
- **`seedDemo.js`** (`npm run seed:demo`): Idempotently creates the demo doctor (`doctor@medicare.demo`) and demo patient (`patient@medicare.demo`).
- **`resetDb.js`** (`npm run reset-db`): Deletes `medicare.db` (+ `-wal`/`-shm`) and recreates fresh seeded tables.
- **`testReportEngine.js`** (`npm run test:reports`): Automated assertions proving the 55-test engine handles messy PDFs, tables, ranges, unit conversions, sex-specific ranges, and T3/T4/B12/HbA1c names.

---

## Frontend (`client/src/`)

Built with **React 19 + Vite 8 + Tailwind CSS v4**. `vite.config.js` proxies `/api` requests to `http://localhost:5000` so everything runs same-origin on `localhost`.

- **`index.css`**: Imports Plus Jakarta Sans and Tailwind CSS v4, overrides the `teal-*` color scale to forest greens, sets the cream (`#f4efe6`) background, and defines the ECG & background blob animations (respecting `prefers-reduced-motion`).
- **`main.jsx`**: Mounts React, wraps `<App />` in `<BrowserRouter>` and `<AuthProvider>`.
- **`AuthContext.jsx`**: Sets `axios.defaults.withCredentials = true`, calls `GET /api/auth/me` on mount to restore the logged-in user, and provides `login`, `register`, `logout`, `isDoctor`, and `isPatient`.
- **`components/ProtectedRoute.jsx`**: Redirects logged-out users to `/login` (remembering where they wanted to go) and renders a clear `403` Access Denied card if a user lacks the required role.
- **`LiveBackground.jsx`**: Subtle drifting background blobs and faint animated heartbeat SVG line.
- **`App.jsx`**: Sticky glassmorphism navbar (adapts links to logged-out / patient / doctor), animated route transitions with Framer Motion, route guards, and footer disclaimer.
- **`pages/Home.jsx`**: Landing page with bento hero, live counts fetched from public `GET /api/summary`, decorative live heart-rate card, and expanding module cards.
- **`pages/AuthPage.jsx`**: Login and Register forms with Patient/Doctor tabs, secret code input on Doctor tab, optional age/sex on Patient tab, show-password toggle, and client + server error handling.
- **`pages/PatientDashboard.jsx`** (`/my-health`): Patient-only portal showing simulated latest vitals, queue position + inline Book a visit, alert history, and expandable lab reports.
- **`pages/ReportAnalyzer.jsx`** (`/reports`): PDF upload or pasted-text analyzer. Patients save privately to their own account; doctors pick a patient (or arrive pre-selected via `?patientId=`). Shows category badges, sex-range basis, unit conversions, optional Gemini overview, `Mode: rules`, and disclaimer.
- **`pages/Dashboard.jsx`** (`/dashboard`): Doctor-only live monitoring dashboard (polls every 3 s), active alerts with Acknowledge button, Simulate emergency demo button, Recharts trend chart, and collapsible **Alert thresholds** settings panel.
- **`pages/PatientHistory.jsx`** (`/patients/:id`): Doctor-only patient record with risk/report flags, **+ Upload report** shortcut, private **Doctor notes** (add & delete own), past reports, and alert history.
- **`pages/Queue.jsx`** (`/queue`): Visit booking form, estimated wait cards, live queue list (anonymized for patients, full for doctors), status buttons (`Start consult`, `Mark done`), and doctor assignment dropdown.
