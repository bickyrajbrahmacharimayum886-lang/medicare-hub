import express from "express";
import db from "./db.js";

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

const rnd = (n) => (Math.random() - 0.5) * 2 * n;
const lastReading = {};
const forced = {}; // patientId -> time until which readings are forced bad (demo spike)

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

function tick() {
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
  // Keep the table small
  db.prepare("DELETE FROM vitals WHERE id < (SELECT MAX(id) FROM vitals) - 600").run();
}
tick();
setInterval(tick, 4000);

// ---------- Vitals routes ----------
const vitalsRouter = express.Router();

vitalsRouter.get("/latest", (req, res) => {
  const rows = db
    .prepare(
      `SELECT v.*, p.name, p.reportFlag, p.riskLevel
       FROM vitals v JOIN patients p ON p.id = v.patientId
       WHERE v.id IN (SELECT MAX(id) FROM vitals GROUP BY patientId) ORDER BY p.id`
    )
    .all();
  res.json(
    rows.map((v) => ({
      patientId: v.patientId, name: v.name,
      heartRate: v.heartRate, spo2: v.spo2, systolic: v.systolic, diastolic: v.diastolic,
      temperature: v.temperature, status: v.status, timestamp: v.timestamp,
      reportFlag: Boolean(v.reportFlag), riskLevel: v.riskLevel,
    }))
  );
});

vitalsRouter.get("/:patientId/history", (req, res) => {
  const limit = Number(req.query.limit) || 20;
  const rows = db
    .prepare("SELECT * FROM vitals WHERE patientId = ? ORDER BY id DESC LIMIT ?")
    .all(req.params.patientId, limit);
  res.json(rows.reverse());
});

// Demo helper: forces a dangerous reading for ~12 seconds
vitalsRouter.post("/spike/:patientId", (req, res) => {
  forced[Number(req.params.patientId)] = Date.now() + 12000;
  tick();
  res.json({ ok: true });
});

// ---------- Alerts routes ----------
export const alertsRouter = express.Router();

alertsRouter.get("/", (req, res) => {
  const rows = db
    .prepare(
      `SELECT a.*, p.name AS patientName FROM alerts a JOIN patients p ON p.id = a.patientId
       WHERE a.acknowledged = 0 ORDER BY a.id DESC LIMIT 50`
    )
    .all();
  res.json(rows.map((a) => ({ ...a, acknowledged: Boolean(a.acknowledged) })));
});

alertsRouter.post("/:id/acknowledge", (req, res) => {
  db.prepare("UPDATE alerts SET acknowledged = 1 WHERE id = ?").run(req.params.id);
  res.json({ ok: true });
});
alertsRouter.get("/patient/:patientId", (req, res) => {
  const rows = db
    .prepare("SELECT * FROM alerts WHERE patientId = ? ORDER BY id DESC LIMIT 50")
    .all(req.params.patientId);
  res.json(rows.map((a) => ({ ...a, acknowledged: Boolean(a.acknowledged) })));
});

// ---------- Thresholds routes ----------
export const thresholdsRouter = express.Router();

thresholdsRouter.get("/", (req, res) => res.json(getThresholds()));

thresholdsRouter.put("/", (req, res) => {
  const up = db.prepare(
    `INSERT INTO thresholds (metric, min, max) VALUES (?, ?, ?)
     ON CONFLICT(metric) DO UPDATE SET min = excluded.min, max = excluded.max`
  );
  for (const [metric, { min = null, max = null }] of Object.entries(req.body)) {
    up.run(metric, min, max);
  }
  res.json(getThresholds());
});

export default vitalsRouter;