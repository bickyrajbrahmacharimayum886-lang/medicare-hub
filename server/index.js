// Load environment variables from server/.env BEFORE any other module reads process.env
import "dotenv/config";

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import db from "./db.js";
import authRouter from "./auth.js";
import reportsRouter from "./reports.js";
import vitalsRouter, { alertsRouter, thresholdsRouter } from "./vitals.js";
import queueRouter from "./queue.js";
import notesRouter from "./notes.js";
import { getJwtSecret, requireAuth, requireRole } from "./middleware/auth.js";
import { seedDemoAccounts } from "./scripts/seedDemo.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Fail fast on startup if JWT_SECRET is missing or too short.
try {
  getJwtSecret();
} catch (err) {
  console.error(`\n[Startup Error] ${err.message}\n`);
  process.exit(1);
}

const app = express();

// Trust the first reverse proxy (needed on Render so rate-limiting & secure cookies work over HTTPS).
app.set("trust proxy", 1);

// Security headers (allows Google Fonts when serving the built React client).
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        fontSrc: ["'self'", "https://fonts.gstatic.com"],
        imgSrc: ["'self'", "data:"],
        scriptSrc: ["'self'"],
        connectSrc: ["'self'"],
      },
    },
  })
);

// Allow requests from the frontend dev server or Render origin (with cookies enabled).
app.use(
  cors({
    origin: process.env.CLIENT_ORIGIN || process.env.RENDER_EXTERNAL_URL || "http://localhost:5173",
    credentials: true,
  })
);

app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

// Public health check
app.get("/api/health", (req, res) => {
  res.json({ ok: true });
});

// Public live numbers for the home page (aggregate counts ONLY — no personal data!)
app.get("/api/summary", (req, res) => {
  const waiting = db.prepare("SELECT COUNT(*) AS c FROM queue WHERE status = 'waiting'").get().c;
  res.json({
    activeAlerts: db.prepare("SELECT COUNT(*) AS c FROM alerts WHERE acknowledged = 0").get().c,
    currentWaitMinutes: waiting * 10,
    reportsAnalyzed: db.prepare("SELECT COUNT(*) AS c FROM reports").get().c,
    patientsWaiting: waiting,
    patientCount: db.prepare("SELECT COUNT(*) AS c FROM patients").get().c,
  });
});

// Authentication routes (register, login, logout, me, doctors)
app.use("/api/auth", authRouter);

// Patient records:
app.get("/api/patients", requireAuth, requireRole("doctor"), (req, res) => {
  const patients = db.prepare("SELECT * FROM patients ORDER BY id").all();
  res.json(patients.map((p) => ({ ...p, reportFlag: Boolean(p.reportFlag) })));
});

app.get("/api/patients/:id", requireAuth, (req, res) => {
  const targetId = Number(req.params.id);
  if (!Number.isInteger(targetId) || targetId <= 0) {
    return res.status(400).json({ error: "Invalid patient ID." });
  }
  if (req.user.role !== "doctor" && req.user.patientId !== targetId) {
    return res.status(403).json({ error: "You can only view your own patient record." });
  }

  const p = db.prepare("SELECT * FROM patients WHERE id = ?").get(targetId);
  if (!p) return res.status(404).json({ error: "Patient not found." });
  res.json({ ...p, reportFlag: Boolean(p.reportFlag) });
});

// Protected feature routers
app.use("/api/reports", reportsRouter);
app.use("/api/vitals", vitalsRouter);
app.use("/api/alerts", alertsRouter);
app.use("/api/thresholds", thresholdsRouter);
app.use("/api/queue", queueRouter);
app.use("/api/notes", notesRouter);

// Unknown /api routes return clean JSON 404
app.use("/api", (req, res) => {
  res.status(404).json({ error: "API route not found." });
});

// Optional single-service production serving: if client/dist exists, serve the React app.
// Express 5 uses "/{*splat}" instead of "*" for wildcard catch-all routes.
const clientDist = path.join(__dirname, "..", "client", "dist");
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get("/{*splat}", (req, res) => {
    res.sendFile(path.join(clientDist, "index.html"));
  });
}

// Global error handler — never leaks stack traces to clients
app.use((err, req, res, next) => {
  if (err?.code === "LIMIT_FILE_SIZE") {
    return res.status(400).json({ error: "Uploaded file is too large (max 10 MB)." });
  }
  if (err?.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Invalid JSON in request body." });
  }
  console.error("Unhandled error:", err.message);
  res.status(500).json({ error: "Something went wrong on the server." });
});

// Auto-seed demo accounts on startup if the users table is empty
// (useful on Render free tier where the SQLite file resets on restart).
const seeded = await seedDemoAccounts({ onlyIfUsersEmpty: true, quiet: true });
if (seeded) {
  console.log("Auto-seeded demo doctor and patient accounts (users table was empty).");
}

const PORT = Number(process.env.PORT) || 5000;
app.listen(PORT, () => {
  console.log(`MediCare Hub server running on http://localhost:${PORT}`);
  if (fs.existsSync(clientDist)) {
    console.log(`Serving built client from ${clientDist}`);
  }
});
