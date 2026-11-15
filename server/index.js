import queueRouter from "./queue.js";
import vitalsRouter, { alertsRouter, thresholdsRouter } from "./vitals.js";
import reportsRouter from "./reports.js";
import express from "express";
import cors from "cors";
import db from "./db.js";

const app = express();
app.use(cors());
app.use(express.json());

// Quick check that the server is alive
app.get("/api/health", (req, res) => {
  res.json({ ok: true });
});

// Patients (shared record used by all three modules)
app.get("/api/patients", (req, res) => {
  const patients = db.prepare("SELECT * FROM patients").all();
  res.json(
    patients.map((p) => ({ ...p, reportFlag: Boolean(p.reportFlag) }))
  );
});

app.get("/api/patients/:id", (req, res) => {
  const p = db.prepare("SELECT * FROM patients WHERE id = ?").get(req.params.id);
  if (!p) return res.status(404).json({ error: "Patient not found" });
  res.json({ ...p, reportFlag: Boolean(p.reportFlag) });
});
app.use("/api/reports", reportsRouter);
app.use("/api/vitals", vitalsRouter);
app.use("/api/alerts", alertsRouter);
app.use("/api/thresholds", thresholdsRouter);

// Live numbers for the home page cards
app.get("/api/summary", (req, res) => {
  const waiting = db.prepare("SELECT COUNT(*) AS c FROM queue WHERE status = 'waiting'").get().c;
  res.json({
    activeAlerts: db.prepare("SELECT COUNT(*) AS c FROM alerts WHERE acknowledged = 0").get().c,
    currentWaitMinutes: waiting * 10,
    reportsAnalyzed: db.prepare("SELECT COUNT(*) AS c FROM reports").get().c,
    patientsWaiting: waiting,
  });
});
app.use("/api/queue", queueRouter);
const PORT = 5000;
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});