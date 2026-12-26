import express from "express";
import db from "./db.js";
import { requireAuth, requireRole } from "./middleware/auth.js";

// Normal-range baseline per patient, so each one looks a little different
const baselines = {};
function baseline(id) {
  if (!baselines[id]) {
    baselines[id] = {
      heartRate: 70 + ((id * 7) % 15),
      spo2: 97,
      systolic: 115 + ((id * 5) % 15),
      diastolic: 78,
      temperature: 36.8,
    };
  }
  return baselines[id];
}

// Beyond these values an alert becomes "critical"
const CRITICAL = {
  heartRate: { min: 40, max: 130 },
  spo2: { min: 90 },
  systolic: { max: 170 },
  temperature: { max: 39.5 },
};

const ALLOWED_METRICS = new Set(["heartRate", "spo2", "systolic", "temperature"]);

const rnd = (n) => (Math.random() - 0.5) * 2 * n;
const lastReading = {};
const forced = {}; // patientId -> timestamp until which readings are forced bad (demo spike)

function nextReading(id) {
  if (forced[id] && forced[id] > Date.now()) {
    return {
      heartRate: 136 + Math.round(rnd(3)),
      spo2: 88 + Math.round(rnd(1)),
      systolic: 172 + Math.round(rnd(3)),
      diastolic: 105,
      temperature: 38.9,
    };
  }
  const b = baseline(id);
  const prev = lastReading[id] || b;
  const pull = (cur, base, noise) => cur + (base - cur) * 0.3 + rnd(noise);
  return {
    heartRate: Math.round(pull(prev.heartRate, b.heartRate, 4)),
    spo2: Math.min(100, Math.round(pull(prev.spo2, b.spo2, 1))),
    systolic: Math.round(pull(prev.systolic, b.systolic, 5)),
    diastolic: Math.round(pull(prev.diastolic, b.diastolic, 3)),
    temperature: Math.round(pull(prev.temperature, b.temperature, 0.15) * 10) / 10,
  };
}

function getThresholds() {
  const out = {};
  db.prepare("SELECT * FROM thresholds").all().forEach((t) => {
    out[t.metric] = { min: t.min, max: t.max };
  });
  return out;
}

// Cross-module rule: a critical alert raises risk and moves the patient up the queue
function escalate(patientId) {
  db.prepare("UPDATE patients SET riskLevel = 'critical' WHERE id = ?").run(patientId);
  db.prepare("UPDATE queue SET priority = 'critical' WHERE patientId = ? AND status = 'waiting'").run(patientId);
}

function evaluate(patientId, r) {
  const th = getThresholds();
  let status = "normal";
  for (const metric of Object.keys(th)) {
    const v = r[metric];
    const { min, max } = th[metric];
    let breach = null;
    if (min != null && v < min) breach = min;
    else if (max != null && v > max) breach = max;
    if (breach === null) continue;

    const c = CRITICAL[metric] || {};
    const isCritical = (c.min != null && v < c.min) || (c.max != null && v > c.max);
    const severity = isCritical ? "critical" : "warning";
    if (severity === "critical") status = "critical";
    else if (status !== "critical") status = "warning";

    const open = db
      .prepare("SELECT id, severity FROM alerts WHERE patientId = ? AND metric = ? AND acknowledged = 0")
      .get(patientId, metric);
    if (!open) {
      db.prepare(
        "INSERT INTO alerts (patientId, metric, value, threshold, severity) VALUES (?, ?, ?, ?, ?)"
      ).run(patientId, metric, v, breach, severity);
    } else if (open.severity === "warning" && severity === "critical") {
      db.prepare("UPDATE alerts SET severity = 'critical', value = ? WHERE id = ?").run(v, open.id);
    }
    if (severity === "critical") escalate(patientId);
  }
  return status;
}

// Immediately create one simulated reading for a newly registered patient
// so their Patient Dashboard isn't blank for the first 4 seconds.
export function generateReadingForPatient(patientId) {
  try {
    const r = nextReading(patientId);
    lastReading[patientId] = r;
    const status = evaluate(patientId, r);
    db.prepare(
      "INSERT INTO vitals (patientId, heartRate, spo2, systolic, diastolic, temperature, status, timestamp) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
    ).run(patientId, r.heartRate, r.spo2, r.systolic, r.diastolic, r.temperature, status, new Date().toISOString());
  } catch (err) {
    console.error("Seed vital error:", err.message);
  }
}

// Simulated vital-sign generator (runs every 4 seconds)
function tick() {
  try {
    const patients = db.prepare("SELECT id FROM patients").all();
    const insert = db.prepare(
      "INSERT INTO vitals (patientId, heartRate, spo2, systolic, diastolic, temperature, status, timestamp) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
    );
    for (const { id } of patients) {
      const r = nextReading(id);
      lastReading[id] = r;
      const status = evaluate(id, r);
      insert.run(id, r.heartRate, r.spo2, r.systolic, r.diastolic, r.temperature, status, new Date().toISOString());
    }
    // Keep the table from growing forever
    db.prepare("DELETE FROM vitals WHERE id < (SELECT MAX(id) FROM vitals) - 600").run();
  } catch (err) {
    console.error("Vitals simulator tick error:", err.message);
  }
}
tick();
setInterval(tick, 4000);

// ---------- Vitals routes ----------
const vitalsRouter = express.Router();

// IMPORTANT: Specific routes (/latest, /me) MUST come BEFORE /:patientId/history in Express.

// Doctor-only: latest vitals for all patients (monitoring dashboard)
vitalsRouter.get("/latest", requireAuth, requireRole("doctor"), (req, res) => {
  const rows = db
    .prepare(
      `SELECT v.*, p.name, p.reportFlag, p.riskLevel
       FROM vitals v JOIN patients p ON p.id = v.patientId
       WHERE v.id IN (SELECT MAX(id) FROM vitals GROUP BY patientId) ORDER BY p.id`
    )
    .all();
  res.json(
    rows.map((v) => ({
      patientId: v.patientId,
      name: v.name,
      heartRate: v.heartRate,
      spo2: v.spo2,
      systolic: v.systolic,
      diastolic: v.diastolic,
      temperature: v.temperature,
      status: v.status,
      timestamp: v.timestamp,
      reportFlag: Boolean(v.reportFlag),
      riskLevel: v.riskLevel,
      simulated: true,
    }))
  );
});

// Logged-in patient: own latest vitals reading (clearly marked simulated)
vitalsRouter.get("/me", requireAuth, (req, res) => {
  if (!req.user.patientId) {
    return res.status(400).json({ error: "Only patient accounts have personal vitals." });
  }
  const v = db
    .prepare(
      `SELECT v.*, p.name, p.reportFlag, p.riskLevel
       FROM vitals v JOIN patients p ON p.id = v.patientId
       WHERE v.patientId = ?
       ORDER BY v.id DESC LIMIT 1`
    )
    .get(req.user.patientId);

  if (!v) return res.json(null);

  res.json({
    patientId: v.patientId,
    name: v.name,
    heartRate: v.heartRate,
    spo2: v.spo2,
    systolic: v.systolic,
    diastolic: v.diastolic,
    temperature: v.temperature,
    status: v.status,
    timestamp: v.timestamp,
    reportFlag: Boolean(v.reportFlag),
    riskLevel: v.riskLevel,
    simulated: true,
  });
});

// Doctors can view any patient's history; patients can view ONLY their own.
vitalsRouter.get("/:patientId/history", requireAuth, (req, res) => {
  const targetId = Number(req.params.patientId);
  if (!Number.isInteger(targetId) || targetId <= 0) {
    return res.status(400).json({ error: "Invalid patient ID." });
  }
  if (req.user.role !== "doctor" && req.user.patientId !== targetId) {
    return res.status(403).json({ error: "You can only view your own vitals history." });
  }

  const rawLimit = Number(req.query.limit);
  const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(Math.trunc(rawLimit), 1), 200) : 20;

  const rows = db
    .prepare("SELECT * FROM vitals WHERE patientId = ? ORDER BY id DESC LIMIT ?")
    .all(targetId, limit);
  res.json(rows.reverse());
});

// Doctor-only demo helper: forces a dangerous reading for ~12 seconds
vitalsRouter.post("/spike/:patientId", requireAuth, requireRole("doctor"), (req, res) => {
  const targetId = Number(req.params.patientId);
  if (!Number.isInteger(targetId) || targetId <= 0) {
    return res.status(400).json({ error: "Invalid patient ID." });
  }
  const exists = db.prepare("SELECT id FROM patients WHERE id = ?").get(targetId);
  if (!exists) {
    return res.status(404).json({ error: "Patient not found." });
  }

  forced[targetId] = Date.now() + 12000;
  tick();
  res.json({ ok: true });
});

// ---------- Alerts routes ----------
export const alertsRouter = express.Router();

// Doctor-only: all active (unacknowledged) alerts across all patients
alertsRouter.get("/", requireAuth, requireRole("doctor"), (req, res) => {
  const rows = db
    .prepare(
      `SELECT a.*, p.name AS patientName FROM alerts a JOIN patients p ON p.id = a.patientId
       WHERE a.acknowledged = 0 ORDER BY a.id DESC LIMIT 50`
    )
    .all();
  res.json(rows.map((a) => ({ ...a, acknowledged: Boolean(a.acknowledged) })));
});

// Doctors can view any patient's alerts; patients can view ONLY their own.
alertsRouter.get("/patient/:patientId", requireAuth, (req, res) => {
  const targetId = Number(req.params.patientId);
  if (!Number.isInteger(targetId) || targetId <= 0) {
    return res.status(400).json({ error: "Invalid patient ID." });
  }
  if (req.user.role !== "doctor" && req.user.patientId !== targetId) {
    return res.status(403).json({ error: "You can only view your own alerts." });
  }

  const rows = db
    .prepare("SELECT * FROM alerts WHERE patientId = ? ORDER BY id DESC LIMIT 50")
    .all(targetId);
  res.json(rows.map((a) => ({ ...a, acknowledged: Boolean(a.acknowledged) })));
});

// Doctor-only: acknowledge an alert
alertsRouter.post("/:id/acknowledge", requireAuth, requireRole("doctor"), (req, res) => {
  const alertId = Number(req.params.id);
  if (!Number.isInteger(alertId) || alertId <= 0) {
    return res.status(400).json({ error: "Invalid alert ID." });
  }
  const info = db.prepare("UPDATE alerts SET acknowledged = 1 WHERE id = ?").run(alertId);
  if (info.changes === 0) {
    return res.status(404).json({ error: "Alert not found." });
  }
  res.json({ ok: true });
});

// ---------- Thresholds routes (Doctor-only) ----------
export const thresholdsRouter = express.Router();

thresholdsRouter.get("/", requireAuth, requireRole("doctor"), (req, res) => {
  res.json(getThresholds());
});

thresholdsRouter.put("/", requireAuth, requireRole("doctor"), (req, res) => {
  if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
    return res.status(400).json({ error: "Invalid thresholds payload." });
  }

  const updates = [];
  for (const [metric, bounds] of Object.entries(req.body)) {
    if (!ALLOWED_METRICS.has(metric)) {
      return res.status(400).json({ error: `Unknown metric: ${metric}` });
    }
    if (!bounds || typeof bounds !== "object") {
      return res.status(400).json({ error: `Invalid bounds for ${metric}.` });
    }
    const min = bounds.min === null || bounds.min === undefined || bounds.min === "" ? null : Number(bounds.min);
    const max = bounds.max === null || bounds.max === undefined || bounds.max === "" ? null : Number(bounds.max);
    if ((min !== null && !Number.isFinite(min)) || (max !== null && !Number.isFinite(max))) {
      return res.status(400).json({ error: `Thresholds for ${metric} must be valid numbers.` });
    }
    if (min !== null && max !== null && min >= max) {
      return res.status(400).json({ error: `Minimum must be less than maximum for ${metric}.` });
    }
    updates.push([metric, min, max]);
  }

  const up = db.prepare(
    `INSERT INTO thresholds (metric, min, max) VALUES (?, ?, ?)
     ON CONFLICT(metric) DO UPDATE SET min = excluded.min, max = excluded.max`
  );
  const saveAll = db.transaction(() => {
    for (const [metric, min, max] of updates) {
      up.run(metric, min, max);
    }
  });
  saveAll();

  res.json(getThresholds());
});

export default vitalsRouter;
