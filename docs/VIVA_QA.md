# MediCare Hub — Viva Questions & Answers (36 Q&A)

Short, accurate answers you can revise quickly before your viva.

---

### Authentication, Security & Passwords

**1. Why did you replace the Patient/Doctor toggle with real authentication?**
A frontend toggle stored in `localStorage` provides zero security — anyone can flip it in DevTools and call any API directly. Real authentication verifies identity on the server with signed JWTs and enforces permissions on every backend route.

**2. How does password hashing work, and why do you use `bcryptjs` instead of storing plain text?**
Hashing is a one-way cryptographic transform with a random salt (`bcryptjs`, 10 salt rounds). Even if someone stole `medicare.db`, they could not read users' real passwords. We chose `bcryptjs` over native `bcrypt` because it is pure JavaScript and installs cleanly on Windows without C++ build tools.

**3. What is the difference between encryption and hashing?**
Encryption is two-way (you can decrypt it back using a key). Hashing is one-way (you cannot reverse it; you verify a login by hashing the incoming password and comparing).

**4. What is a JWT and what do you store inside it?**
A JSON Web Token has three base64url parts: `header.payload.signature`. Our payload stores only minimal claims — `sub` (user ID), `role`, and `patientId` — signed with `JWT_SECRET` so nobody can tamper with the role.

**5. Why store the JWT in an `httpOnly` cookie instead of `localStorage`?**
JavaScript in the browser cannot read an `httpOnly` cookie, which protects the session token from XSS (Cross-Site Scripting) attacks. Setting `SameSite=Lax` also mitigates CSRF (Cross-Site Request Forgery).

**6. What happens if someone tries to tamper with their cookie to change `role` from `"patient"` to `"doctor"`?**
The server verifies the HMAC signature with `JWT_SECRET`. Changing even one character invalidates the signature, so `jwt.verify()` throws an error, clears the cookie, and returns `401 Unauthorized`.

**7. How do you prevent random people from registering as doctors?**
Doctor registration requires `DOCTOR_SIGNUP_CODE` from `server/.env`. It is never hardcoded, never logged, and never sent to the frontend.

**8. Why do you compare `doctorCode` in constant time (`crypto.timingSafeEqual`)?**
A normal `===` comparison stops at the first mismatched character, leaking tiny timing differences (timing side-channel attack). Hashing both strings with SHA-256 and calling `crypto.timingSafeEqual` takes the same time regardless of where they differ and never leaks the code length.

**9. Why does login return `"Invalid email or password."` for both wrong email and wrong password?**
To prevent **user enumeration** — attackers shouldn't be able to probe which email addresses are registered in the system.

**10. What does `helmet` do?**
`helmet` adds standard HTTP security headers (such as `X-Content-Type-Options: nosniff` and `X-Frame-Options: SAMEORIGIN`) to defend against common web attacks like MIME sniffing and clickjacking.

**11. Why did you add `express-rate-limit`?**
To limit repeated requests to `/api/auth/login` and `/api/auth/register` from the same IP within a 15-minute window, slowing down brute-force password guessing and account spam.

**12. How do you protect Patient A's data from Patient B?**
Two layers:
1. On **read** routes (`/patients/:id`, `/reports?patientId=`, `/alerts/patient/:id`, `/vitals/:id/history`), the server compares the requested ID with `req.user.patientId` and returns `403`.
2. On **write** routes (`POST /reports/analyze`, `POST /queue/book`), the server ignores any `patientId` sent by a patient and always uses `req.user.patientId`.

**13. How does Queue privacy work?**
On `GET /api/queue`, the server itself strips `patientName`, `reason`, `patientId`, and `doctorName` from other patients' entries *before* sending the JSON. Hiding them only in React would still expose them in DevTools → Network.

**14. What is the difference between `401 Unauthorized` and `403 Forbidden`?**
`401` means *"I don't know who you are — please log in."* `403` means *"I know who you are, and you aren't allowed to access this."*

**15. Why are `.env` and `*.db` in `.gitignore`?**
`.env` contains secrets (`JWT_SECRET`, `DOCTOR_SIGNUP_CODE`, optional API keys) that must never be exposed in version control. `*.db` files contain local runtime/user data that should not pollute Git history.

---

### Backend, Express 5 & Database (SQLite)

**16. Why did you choose SQLite (`better-sqlite3`) for this project?**
SQLite needs zero external database server installation — it stores everything in one local file (`server/medicare.db`), supports full relational SQL and transactions, and `better-sqlite3` gives fast, synchronous, clean API calls ideal for a college mini-project.

**17. What is SQLite WAL mode (`journal_mode = WAL`)?**
Write-Ahead Logging appends writes to a `-wal` file instead of locking the whole database. Readers don't block writers and writers don't block readers, which helps while the vitals simulator writes every 4 seconds.

**18. Why did you use a database transaction when registering a patient?**
Registering a patient creates **two** rows: one in `patients` and one in `users`. Wrapping both inside `db.transaction()` ensures atomicity — either both rows succeed or neither is saved, preventing orphan records.

**19. How do you prevent SQL injection?**
Every SQL query uses **parameterized statements** (`db.prepare("... WHERE id = ?").get(id)`), never string concatenation of user input.

**20. What is a foreign key and why did you turn `PRAGMA foreign_keys = ON`?**
A foreign key links a column in one table to the primary key of another (e.g. `notes.patientId → patients.id`). SQLite disables enforcement by default for legacy reasons, so enabling it guarantees referential integrity.

**21. Why does route order matter in Express?**
Express matches routes top-to-bottom. If `/:patientId/history` were registered before `/latest` or `/me`, Express could misinterpret `"latest"` or `"me"` as a `:patientId` parameter.

**22. What changed in Express 5 that you had to watch out for?**
Wildcard route patterns changed (`*` was removed in favor of named wildcards like `/{*splat}` or regexes), and rejected async promises are automatically forwarded to error-handling middleware.

**23. What is CORS, and how does the Vite proxy help?**
Browsers block JavaScript on `localhost:5173` from reading responses from `localhost:5000` unless CORS headers allow it (Cross-Origin Resource Sharing). Our Vite dev server proxies `/api` to port `5000`, so the browser sees every request as same-origin (`localhost:5173/api/...`), making cookies work seamlessly.

**24. Why did you resolve `medicare.db` using `fileURLToPath(import.meta.url)`?**
A relative path like `"medicare.db"` resolves against whichever folder you run `node` from. Resolving relative to `server/db.js` guarantees the server always opens the exact same database file.

**25. Why are SQLite `CURRENT_TIMESTAMP` strings tricky on the frontend?**
SQLite stores UTC timestamps as `"YYYY-MM-DD HH:MM:SS"` without a trailing `"Z"`. Without converting `" "` to `"T"` and appending `"Z"`, JavaScript treats it as local time and shifts the clock by your timezone offset (e.g., +5:30 in India).

---

### Frontend & React

**26. What is React Context (`AuthContext`) and why did you use it?**
Context lets us share global state (the logged-in `user`, `login`, `register`, `logout`) across deeply nested components (Navbar, `ProtectedRoute`, dashboards, forms) without passing props manually through every level ("prop drilling").

**27. Does `ProtectedRoute` provide security?**
No — it only improves user experience (redirecting logged-out users to `/login` and showing a clear message for unauthorized roles). True security is enforced by the Express middleware on the server.

**28. How does the app remember your login after a page refresh?**
When `<AuthProvider>` mounts, it calls `GET /api/auth/me`. The browser automatically sends the `httpOnly` cookie, the server verifies the JWT, and returns the user object to restore React state.

**29. Why use polling (`setInterval`) instead of WebSockets for vitals monitoring?**
Polling every 3–4 seconds over plain HTTP is much simpler to build, debug, and reason about in a student project, and works through any basic proxy. **Trade-off:** WebSockets give lower latency and less overhead at scale, which we list under future scope for real IoT devices.

---

### Report Analyzer & Architecture

**30. How does your report analyzer work without an AI API key?**
It uses a rule-based engine backed by `server/data/referenceRanges.js` containing **55 common adult tests** with aliases, units, unit conversions, sex-specific ranges, critical limits, and plain-language explanations. It also supports an optional `GEMINI_API_KEY` hook that adds a friendlier summary paragraph if present, falling back silently to rules otherwise.

**31. What was the hardest bug in parsing PDF lab reports?**
Three things:
1. `pdf-parse` often strips spaces (`"FastingGlucose182mg/dL70-99"`), so aliases allow optional whitespace (`\s*`).
2. Tests with digits in their names (`HbA1c`, `Vitamin B12`, `T3`, `T4`) can trick naive regexes — we match the complete label first and only scan *after* it.
3. Short names can steal matches from specific names (`"Cholesterol"` matching `"LDL Cholesterol"`), solved by sorting **all `(test, alias)` pairs globally by length descending** and tracking `claimedSpans`.

**32. How do your three modules actually talk to each other?**
They share the `patients` table as the single source of truth:
1. An **abnormal lab report** sets `patients.reportFlag = 1` and `riskLevel = 'watch'`, which displays as a badge on the Doctor Monitoring dashboard.
2. A **critical vitals alert** sets `patients.riskLevel = 'critical'` and automatically upgrades that patient's waiting **queue entry** to `priority = 'critical'`, jumping them to the front.

**33. Why are doctor notes (`notes` table) restricted to doctors only?**
Clinical working notes are internal staff observations (e.g. follow-up reminders or suspected differentials). Only doctors can read or create them, and only the authoring doctor can delete their own note.

**34. What are the main limitations of MediCare Hub?**
1. Vitals are **simulated**, not read from real medical sensors.
2. Lab report parsing works on **text-based PDFs**; scanned photo PDFs require OCR (not yet implemented).
3. Reference ranges are **general adult ranges** (not pediatric/pregnancy-specific) and are **not medical advice**.
4. SQLite is a single-file database suited for local/small deployments, not large multi-hospital clusters.

**35. What happens if `GEMINI_API_KEY` is missing or stops working?**
Nothing breaks! `reportSummaryProvider.js` catches errors/timeouts (6s) and silently returns the deterministic rule-based summary with `summaryProvider: "rules"` and `mode: "rules"`.

**36. If you had one more month, what would you add next?**
OCR via Tesseract for scanned reports, real-time alerts via WebSockets + MQTT sensor ingestion, PostgreSQL migration for cloud scale, appointment time slots with reminders, and downloadable PDF summaries.
