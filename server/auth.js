import crypto from "crypto";
import express from "express";
import bcrypt from "bcryptjs";
import rateLimit from "express-rate-limit";
import db from "./db.js";
import { generateReadingForPatient } from "./vitals.js";
import {
  clearAuthCookie,
  getSafeUserById,
  requireAuth,
  requireRole,
  setAuthCookie,
  signAuthToken,
} from "./middleware/auth.js";

const router = express.Router();

// Rate limit login and registration to slow down brute-force / spam attacks.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many login attempts. Please wait a few minutes and try again." },
});

const registerLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many registration attempts. Please try again later." },
});

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VALID_SEX = new Set(["female", "male", "other", "unspecified"]);

// Constant-time string comparison using SHA-256 digests so timingEqual
// always receives equal-length buffers and never leaks code length or value.
function constantTimeEqual(input, expected) {
  if (typeof input !== "string" || typeof expected !== "string") return false;
  const a = crypto.createHash("sha256").update(input).digest();
  const b = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

// POST /api/auth/register
// Patients register freely (and get a linked row in "patients").
// Doctors must provide the secret DOCTOR_SIGNUP_CODE from server/.env.
router.post("/register", registerLimiter, async (req, res) => {
  try {
    const rawName = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    const rawEmail = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    const role = req.body?.role === "doctor" ? "doctor" : "patient";
    const doctorCode = typeof req.body?.doctorCode === "string" ? req.body.doctorCode.trim() : "";

    // Validate shared fields
    if (rawName.length < 2 || rawName.length > 80) {
      return res.status(400).json({ error: "Name must be between 2 and 80 characters." });
    }
    if (!EMAIL_RE.test(rawEmail) || rawEmail.length > 120) {
      return res.status(400).json({ error: "Please enter a valid email address." });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: "Password must be at least 8 characters long." });
    }
    if (password.length > 128) {
      return res.status(400).json({ error: "Password is too long (maximum 128 characters)." });
    }

    // Check role-specific requirements
    let parsedAge = null;
    let parsedSex = "unspecified";

    if (role === "doctor") {
      const configuredCode = process.env.DOCTOR_SIGNUP_CODE;
      if (!configuredCode || configuredCode.trim().length === 0) {
        return res.status(503).json({
          error: "Doctor registration is not configured on this server.",
        });
      }
      if (!doctorCode || !constantTimeEqual(doctorCode, configuredCode.trim())) {
        return res.status(403).json({ error: "Invalid doctor signup code." });
      }
    } else {
      if (req.body?.age !== undefined && req.body?.age !== "") {
        const n = Number(req.body.age);
        if (!Number.isInteger(n) || n < 0 || n > 120) {
          return res.status(400).json({ error: "Age must be a whole number between 0 and 120." });
        }
        parsedAge = n;
      }
      if (typeof req.body?.sex === "string" && VALID_SEX.has(req.body.sex.toLowerCase())) {
        parsedSex = req.body.sex.toLowerCase();
      }
    }

    // Reject duplicate email cleanly
    const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(rawEmail);
    if (existing) {
      return res.status(409).json({ error: "An account with this email already exists." });
    }

    // Hash the password with bcryptjs (10 salt rounds = good security & fast on laptops)
    const passwordHash = await bcrypt.hash(password, 10);

    // Transaction: if creating a patient, both "patients" and "users" rows succeed together.
    const createAccount = db.transaction(() => {
      let patientId = null;
      if (role === "patient") {
        const pInfo = db
          .prepare("INSERT INTO patients (name, age, sex) VALUES (?, ?, ?)")
          .run(rawName, parsedAge, parsedSex);
        patientId = Number(pInfo.lastInsertRowid);
      }

      const uInfo = db
        .prepare(
          "INSERT INTO users (name, email, passwordHash, role, patientId) VALUES (?, ?, ?, ?, ?)"
        )
        .run(rawName, rawEmail, passwordHash, role, patientId);

      return Number(uInfo.lastInsertRowid);
    });

    const userId = createAccount();
    const user = getSafeUserById(userId);
    if (user.role === "patient" && user.patientId) {
      generateReadingForPatient(user.patientId);
    }
    const token = signAuthToken(user);
    setAuthCookie(res, token);

    return res.status(201).json({ user });
  } catch (err) {
    if (err.code === "SQLITE_CONSTRAINT_UNIQUE") {
      return res.status(409).json({ error: "An account with this email already exists." });
    }
    console.error("Register error:", err.message);
    return res.status(500).json({ error: "Could not create account. Please try again." });
  }
});

// POST /api/auth/login
// Always returns a generic error message on bad email/password to prevent user enumeration.
router.post("/login", loginLimiter, async (req, res) => {
  try {
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";

    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required." });
    }

    const row = db
      .prepare("SELECT id, email, passwordHash, role, patientId FROM users WHERE email = ?")
      .get(email);

    if (!row) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    const matches = await bcrypt.compare(password, row.passwordHash);
    if (!matches) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    const user = getSafeUserById(row.id);
    const token = signAuthToken(user);
    setAuthCookie(res, token);

    return res.json({ user });
  } catch (err) {
    console.error("Login error:", err.message);
    return res.status(500).json({ error: "Could not log in. Please try again." });
  }
});

// POST /api/auth/logout
router.post("/logout", (req, res) => {
  clearAuthCookie(res);
  res.json({ ok: true });
});

// GET /api/auth/me
// Used by the React app on page load to restore the current logged-in session.
router.get("/me", requireAuth, (req, res) => {
  res.json({ user: req.user });
});

// GET /api/auth/doctors (Doctor-only)
// Returns safe doctor list so staff can assign a doctor to a queue entry.
router.get("/doctors", requireAuth, requireRole("doctor"), (req, res) => {
  const doctors = db
    .prepare("SELECT id, name, email FROM users WHERE role = 'doctor' ORDER BY name")
    .all();
  res.json(doctors);
});

export default router;
