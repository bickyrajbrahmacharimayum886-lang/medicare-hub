import express from "express";
import db from "./db.js";
import { requireAuth, requireRole } from "./middleware/auth.js";

const router = express.Router();
const AVG_CONSULT_MINUTES = 10;

// Simple rule-based triage (not ML): urgent keywords or a critical patient raise priority
const URGENT_WORDS = ["chest pain", "breath", "bleeding", "unconscious", "stroke", "seizure", "severe"];

function triage(reason, patientId) {
  if (patientId) {
    const p = db.prepare("SELECT riskLevel FROM patients WHERE id = ?").get(patientId);
    if (p && p.riskLevel === "critical") return "critical";
  }
  const r = (reason || "").toLowerCase();
  return URGENT_WORDS.some((w) => r.includes(w)) ? "urgent" : "normal";
}

// Order: in-consult first, then critical > urgent > normal, then first come first served
function buildQueue() {
  const rows = db
    .prepare(
      `SELECT q.*, d.name AS doctorName
       FROM queue q
       LEFT JOIN users d ON d.id = q.doctorId
       WHERE q.status != 'done'
       ORDER BY CASE q.status WHEN 'in-consult' THEN 0 ELSE 1 END,
                CASE q.priority WHEN 'critical' THEN 0 WHEN 'urgent' THEN 1 ELSE 2 END,
                q.id`
    )
    .all();

  let ahead = 0;
  const entries = rows.map((r) => {
    if (r.status === "waiting") {
      const e = { ...r, position: ahead + 1, estimatedWaitMinutes: ahead * AVG_CONSULT_MINUTES };
      ahead++;
      return e;
    }
    return { ...r, position: 0, estimatedWaitMinutes: 0 };
  });

  return {
    averageConsultMinutes: AVG_CONSULT_MINUTES,
    currentWaitMinutes: ahead * AVG_CONSULT_MINUTES,
    entries,
  };
}

// GET /api/queue
// - Doctors see every queue entry in full.
// - Patients see ONLY their own entries in full; everyone else is anonymized ON THE SERVER
//   (no name, no reason, no patientId — safe even if someone inspects the Network tab!).
router.get("/", requireAuth, (req, res) => {
  const full = buildQueue();

  if (req.user.role === "doctor") {
    return res.json(full);
  }

  const sanitizedEntries = full.entries.map((e) => {
    if (e.patientId != null && e.patientId === req.user.patientId) {
      return { ...e, isMine: true };
    }
    return {
      id: e.id,
      isMine: false,
      priority: e.priority,
      status: e.status,
      position: e.position,
      estimatedWaitMinutes: e.estimatedWaitMinutes,
    };
  });

  return res.json({
    averageConsultMinutes: full.averageConsultMinutes,
    currentWaitMinutes: full.currentWaitMinutes,
    entries: sanitizedEntries,
  });
});

// POST /api/queue/book
// - Patients: ALWAYS booked under their own patientId & name.
// - Doctors: can book for an existing patientId or a walk-in patientName.
router.post("/book", requireAuth, (req, res) => {
  const rawReason = typeof req.body?.reason === "string" ? req.body.reason.trim() : "";
  if (!rawReason) {
    return res.status(400).json({ error: "Please enter the reason for the visit." });
  }
  if (rawReason.length > 300) {
    return res.status(400).json({ error: "Reason must be under 300 characters." });
  }

  let patientId = null;
  let patientName = "";
  let doctorId = null;

  if (req.user.role === "patient") {
    patientId = req.user.patientId;
    patientName = req.user.name;
    if (!patientId) {
      return res.status(400).json({ error: "No patient record is linked to your account." });
    }
  } else {
    patientId = req.body?.patientId ? Number(req.body.patientId) : null;
    patientName = typeof req.body?.patientName === "string" ? req.body.patientName.trim() : "";

    if (patientId !== null) {
      if (!Number.isInteger(patientId) || patientId <= 0) {
        return res.status(400).json({ error: "Invalid patient ID." });
      }
      const p = db.prepare("SELECT id, name FROM patients WHERE id = ?").get(patientId);
      if (!p) {
        return res.status(404).json({ error: "Selected patient not found." });
      }
      if (!patientName) patientName = p.name;
    }

    if (req.body?.doctorId) {
      const requestedDoc = Number(req.body.doctorId);
      if (!Number.isInteger(requestedDoc) || requestedDoc <= 0) {
        return res.status(400).json({ error: "Invalid doctor ID." });
      }
      const doc = db.prepare("SELECT id FROM users WHERE id = ? AND role = 'doctor'").get(requestedDoc);
      if (!doc) {
        return res.status(404).json({ error: "Selected doctor not found." });
      }
      doctorId = requestedDoc;
    }

    if (!patientName) {
      return res.status(400).json({ error: "Patient name is required." });
    }
  }

  const priority = triage(rawReason, patientId);
  const info = db
    .prepare("INSERT INTO queue (patientId, doctorId, patientName, reason, priority) VALUES (?, ?, ?, ?, ?)")
    .run(patientId, doctorId, patientName, rawReason, priority);

  const entry = buildQueue().entries.find((e) => e.id === Number(info.lastInsertRowid));
  res.status(201).json({ ...entry, isMine: req.user.role === "patient" });
});

// PATCH /api/queue/:id/assign  (Doctor-only)
// Assigns or unassigns a doctor on a queue entry.
router.patch("/:id/assign", requireAuth, requireRole("doctor"), (req, res) => {
  const entryId = Number(req.params.id);
  if (!Number.isInteger(entryId) || entryId <= 0) {
    return res.status(400).json({ error: "Invalid queue entry ID." });
  }

  const exists = db.prepare("SELECT id FROM queue WHERE id = ?").get(entryId);
  if (!exists) {
    return res.status(404).json({ error: "Queue entry not found." });
  }

  let doctorId = null;
  if (req.body?.doctorId !== null && req.body?.doctorId !== undefined && req.body?.doctorId !== "") {
    const requestedDoc = Number(req.body.doctorId);
    if (!Number.isInteger(requestedDoc) || requestedDoc <= 0) {
      return res.status(400).json({ error: "Invalid doctor ID." });
    }
    const doc = db.prepare("SELECT id FROM users WHERE id = ? AND role = 'doctor'").get(requestedDoc);
    if (!doc) {
      return res.status(404).json({ error: "Selected doctor not found." });
    }
    doctorId = requestedDoc;
  }

  db.prepare("UPDATE queue SET doctorId = ? WHERE id = ?").run(doctorId, entryId);
  const entry = buildQueue().entries.find((e) => e.id === entryId);
  res.json(entry || { id: entryId, doctorId });
});

// PATCH /api/queue/:id/status  (Doctor-only)
router.patch("/:id/status", requireAuth, requireRole("doctor"), (req, res) => {
  const entryId = Number(req.params.id);
  if (!Number.isInteger(entryId) || entryId <= 0) {
    return res.status(400).json({ error: "Invalid queue entry ID." });
  }
  const { status } = req.body || {};
  if (!["waiting", "in-consult", "done"].includes(status)) {
    return res.status(400).json({ error: "Invalid status." });
  }

  const exists = db.prepare("SELECT id FROM queue WHERE id = ?").get(entryId);
  if (!exists) {
    return res.status(404).json({ error: "Queue entry not found." });
  }

  db.prepare("UPDATE queue SET status = ? WHERE id = ?").run(status, entryId);
  const entry = buildQueue().entries.find((e) => e.id === entryId);
  res.json(entry || { id: entryId, status });
});

export default router;
