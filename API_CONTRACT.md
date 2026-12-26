# MediCare Hub — API Contract

All endpoints are served under `/api` (Express 5 on port `5000`, proxied from Vite on `5173`).
Authentication uses an **`httpOnly`, `SameSite=Lax` cookie** named `medicare_token` containing a signed JWT (7-day expiry).

**Standard error format:**
```json
{ "error": "Human-readable message" }
```

- `401` — Missing, invalid, or expired session cookie.
- `403` — Logged in, but role or resource ownership does not allow this action.
- `400` / `404` / `409` — Validation failure, missing resource, or duplicate email.

---

## Public Endpoints

### `GET /api/health`
```json
{ "ok": true }
```

### `GET /api/summary`
Aggregate counts only (never returns patient names or personal data):
```json
{
  "activeAlerts": 2,
  "currentWaitMinutes": 30,
  "reportsAnalyzed": 4,
  "patientsWaiting": 3,
  "patientCount": 6
}
```

---

## Authentication (`/api/auth`)

### `POST /api/auth/register` *(rate-limited: 20 / 15 min)*
Request (patient):
```json
{
  "name": "Asha Rao",
  "email": "asha@example.com",
  "password": "Password123!",
  "role": "patient",
  "age": 22,
  "sex": "female"
}
```
Request (doctor):
```json
{
  "name": "Dr. Meera Patel",
  "email": "meera@example.com",
  "password": "Password123!",
  "role": "doctor",
  "doctorCode": "<value from DOCTOR_SIGNUP_CODE in server/.env>"
}
```
Response (`201`, sets `medicare_token` cookie):
```json
{
  "user": {
    "id": 2,
    "name": "Asha Rao",
    "email": "asha@example.com",
    "role": "patient",
    "patientId": 7,
    "age": 22,
    "sex": "female",
    "riskLevel": "normal",
    "reportFlag": false,
    "createdAt": "2026-12-26 17:30:00"
  }
}
```
*(Never returns `passwordHash`.)*

### `POST /api/auth/login` *(rate-limited: 25 / 15 min)*
Request: `{ "email": "...", "password": "..." }`
Response (`200`, sets cookie): `{ "user": { ... } }`
On failure (`401`): `{ "error": "Invalid email or password." }` *(generic message)*.

### `POST /api/auth/logout`
Clears cookie. Response: `{ "ok": true }`.

### `GET /api/auth/me` *(requireAuth)*
Returns `{ "user": { ... } }`.

### `GET /api/auth/doctors` *(requireAuth + doctor)*
```json
[{ "id": 1, "name": "Dr. Meera Patel", "email": "doctor@medicare.demo" }]
```

---

## Patients (`/api/patients`)

### `GET /api/patients` *(requireAuth + doctor)*
Returns array of all patients:
```json
[{ "id": 1, "name": "Ravi Kumar", "age": 54, "sex": "male", "reportFlag": true, "riskLevel": "normal | watch | critical" }]
```

### `GET /api/patients/:id` *(requireAuth; doctor = any, patient = own only)*
Returns single patient object, or `403` if a patient requests another ID.

---

## Lab Report Analyzer (`/api/reports`)

### `POST /api/reports/analyze` *(requireAuth)*
Accepts either `multipart/form-data` with PDF field `file` (max 10 MB) OR JSON/form field `text`.
- **Patients**: server ignores any supplied `patientId` and always saves to `req.user.patientId`.
- **Doctors**: may optionally supply `patientId`.

Response (`200`):
```json
{
  "reportId": 7,
  "patientId": 1,
  "mode": "rules",
  "summaryProvider": "rules",
  "summary": "2 of 3 values are outside the normal range.",
  "friendlyOverview": null,
  "abnormalCount": 2,
  "totalTests": 3,
  "sexUsedForRanges": "female",
  "results": [
    {
      "id": "hemoglobin",
      "name": "Hemoglobin",
      "category": "CBC",
      "value": 10.2,
      "unit": "g/dL",
      "normalRange": "12 - 15.5",
      "rangeBasis": "female",
      "status": "low",
      "explanation": "Hemoglobin is the protein in red blood cells that carries oxygen throughout your body. A low value can cause tiredness..."
    }
  ],
  "disclaimer": "This is NOT medical advice. Reference ranges shown are general adult ranges and may vary by lab, age, sex, and health history. Always consult a qualified doctor."
}
```
*(If `GEMINI_API_KEY` is configured and succeeds, `summaryProvider` is `"gemini"` and `friendlyOverview` holds a short plain-English paragraph; `mode` remains `"rules"`.)*

### `GET /api/reports?patientId=1` *(requireAuth; doctor = any/all, patient = own only)*
Returns array of saved reports (`403` if a patient passes another patient's `patientId`).

### `GET /api/reports/:id/pdf` *(requireAuth; doctor = any, patient = own only)*
Streams a downloadable `application/pdf` summary (`medicare-report-<id>.pdf`) containing the report header, summary, detailed test values, statuses, explanations, and medical disclaimer. Returns `403` if a patient attempts to download another patient's report.

---

## Vitals, Alerts & Thresholds

> **Note:** Vitals readings are simulated every 4 seconds around per-patient baselines.

### `GET /api/vitals/latest` *(requireAuth + doctor)*
```json
[{
  "patientId": 1, "name": "Ravi Kumar",
  "heartRate": 78, "spo2": 97, "systolic": 122, "diastolic": 78, "temperature": 36.8,
  "status": "normal | warning | critical",
  "timestamp": "2026-12-26T17:35:00.000Z",
  "reportFlag": false, "riskLevel": "normal",
  "simulated": true
}]
```

### `GET /api/vitals/me` *(requireAuth; patient)*
Returns the logged-in patient's latest simulated reading (same object shape as above).

### `GET /api/vitals/:patientId/history?limit=20` *(requireAuth; doctor = any, patient = own only)*
`limit` is clamped between `1` and `200`.

### `POST /api/vitals/spike/:patientId` *(requireAuth + doctor)*
Demo helper forcing dangerous vitals for ~12 seconds. Escalates `patients.riskLevel` and waiting queue entries to `critical`.

### `GET /api/alerts` *(requireAuth + doctor)*
Returns up to 50 unacknowledged alerts across all patients.

### `GET /api/alerts/patient/:patientId` *(requireAuth; doctor = any, patient = own only)*
Returns up to 50 alerts (open and acknowledged) for one patient.

### `POST /api/alerts/:id/acknowledge` *(requireAuth + doctor)*
Marks alert acknowledged. Response: `{ "ok": true }`.

### `GET /api/thresholds` *(requireAuth + doctor)*
```json
{
  "heartRate": { "min": 50, "max": 110 },
  "spo2": { "min": 94, "max": null },
  "systolic": { "min": null, "max": 140 },
  "temperature": { "min": null, "max": 38.0 }
}
```

### `PUT /api/thresholds` *(requireAuth + doctor)*
Accepts any subset of `{ heartRate, spo2, systolic, temperature }`. Validates numbers and enforces `min < max` when both are non-null.

---

## Queue (`/api/queue`)

### `GET /api/queue` *(requireAuth)*
- **Doctor:** receives all entries in full (`patientId`, `patientName`, `reason`, `doctorId`, `doctorName`, `priority`, `status`, `position`, `estimatedWaitMinutes`, `bookedAt`).
- **Patient:** receives own entries in full with `"isMine": true`; every other entry is anonymized **on the server** to:
  ```json
  { "id": 2, "isMine": false, "priority": "normal", "status": "waiting", "position": 2, "estimatedWaitMinutes": 10 }
  ```

### `POST /api/queue/book` *(requireAuth)*
- **Patient:** sends `{ "reason": "..." }` (server binds `patientId` & `patientName` from session).
- **Doctor:** sends `{ "patientId"?, "doctorId"?, "patientName"?, "reason": "..." }`.

### `PATCH /api/queue/:id/status` *(requireAuth + doctor)*
Request: `{ "status": "waiting" | "in-consult" | "done" }`.

### `PATCH /api/queue/:id/assign` *(requireAuth + doctor)*
Request: `{ "doctorId": 1 }` (or `null` to unassign).

---

## Clinical Doctor Notes (`/api/notes`) *(all doctor-only)*

### `GET /api/notes?patientId=1`
Returns notes newest first with `doctorName`.

### `POST /api/notes`
Request: `{ "patientId": 1, "text": "Follow up on CBC next week." }`
Response (`201`): created note object.

### `DELETE /api/notes/:id`
Only the doctor who authored the note can delete it (`403` for other doctors).
