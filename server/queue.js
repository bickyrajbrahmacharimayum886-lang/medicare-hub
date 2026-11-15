import express from "express";
import db from "./db.js";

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
      `SELECT * FROM queue WHERE status != 'done'
       ORDER BY CASE status WHEN 'in-consult' THEN 0 ELSE 1 END,
                CASE priority WHEN 'critical' THEN 0 WHEN 'urgent' THEN 1 ELSE 2 END,
                id`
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

router.get("/", (req, res) => res.json(buildQueue()));

router.post("/book", (req, res) => {
  let { patientName, reason, patientId } = req.body || {};
  patientId = patientId ? Number(patientId) : null;

  if (patientId && !patientName) {
    const p = db.prepare("SELECT name FROM patients WHERE id = ?").get(patientId);
    if (p) patientName = p.name;
  }
  if (!patientName || !patientName.trim()) {
    return res.status(400).json({ error: "Patient name is required." });
  }
  if (!reason || !reason.trim()) {
    return res.status(400).json({ error: "Please enter the reason for the visit." });
  }

  const priority = triage(reason, patientId);
  const info = db
    .prepare("INSERT INTO queue (patientId, patientName, reason, priority) VALUES (?, ?, ?, ?)")
    .run(patientId, patientName.trim(), reason.trim(), priority);

  const entry = buildQueue().entries.find((e) => e.id === Number(info.lastInsertRowid));
  res.json(entry);
});

router.patch("/:id/status", (req, res) => {
  const { status } = req.body || {};
  if (!["waiting", "in-consult", "done"].includes(status)) {
    return res.status(400).json({ error: "Invalid status." });
  }
  db.prepare("UPDATE queue SET status = ? WHERE id = ?").run(status, req.params.id);
  const entry = buildQueue().entries.find((e) => e.id === Number(req.params.id));
  res.json(entry || { id: Number(req.params.id), status });
});

export default router;