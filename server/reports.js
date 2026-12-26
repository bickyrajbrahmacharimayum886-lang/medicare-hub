import express from "express";
import multer from "multer";
import pdf from "pdf-parse/lib/pdf-parse.js";
import db from "./db.js";
import { requireAuth } from "./middleware/auth.js";
import { analyzeReportText, REPORT_DISCLAIMER } from "./services/reportEngine.js";
import { generateFriendlySummary } from "./services/reportSummaryProvider.js";
import { streamReportPdf } from "./services/pdfExporter.js";

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype === "application/pdf" || file.originalname.toLowerCase().endsWith(".pdf")) {
      cb(null, true);
    } else {
      cb(new Error("Only PDF files are allowed."));
    }
  },
});

// POST /api/reports/analyze  (PDF file or pasted text)
// - Patients: ALWAYS attached to their own patientId (cannot upload for someone else).
// - Doctors: may choose a patientId (validated to exist in the database).
router.post("/analyze", requireAuth, upload.single("file"), async (req, res) => {
  try {
    let patientId = null;
    let patientSex = "unspecified";

    if (req.user.role === "patient") {
      // Server enforces ownership — ignore any patientId sent by the client.
      patientId = req.user.patientId;
      if (!patientId) {
        return res.status(400).json({ error: "No patient record is linked to your account." });
      }
      const p = db.prepare("SELECT sex FROM patients WHERE id = ?").get(patientId);
      if (p?.sex) patientSex = p.sex;
    } else if (req.body?.patientId) {
      const requestedId = Number(req.body.patientId);
      if (!Number.isInteger(requestedId) || requestedId <= 0) {
        return res.status(400).json({ error: "Invalid patient ID." });
      }
      const exists = db.prepare("SELECT id, sex FROM patients WHERE id = ?").get(requestedId);
      if (!exists) {
        return res.status(404).json({ error: "Selected patient not found." });
      }
      patientId = requestedId;
      if (exists.sex) patientSex = exists.sex;
    }

    let text = typeof req.body?.text === "string" ? req.body.text : "";
    if (req.file) {
      const parsed = await pdf(req.file.buffer);
      text = parsed.text;
    }
    if (!text.trim()) {
      return res.status(400).json({
        error: "No readable text found. Upload a text-based PDF or paste the report text.",
      });
    }

    const results = analyzeReportText(text, { sex: patientSex });
    if (results.length === 0) {
      return res.status(400).json({
        error: "No known lab values found in this report.",
      });
    }

    const abnormalCount = results.filter((r) => r.status !== "normal").length;
    const { summary, summaryProvider, friendlyOverview } = await generateFriendlySummary(results);

    const info = db
      .prepare(
        "INSERT INTO reports (patientId, summary, abnormalCount, resultsJson) VALUES (?, ?, ?, ?)"
      )
      .run(patientId, summary, abnormalCount, JSON.stringify(results));

    // Cross-module rule: abnormal report flags the patient for doctors
    if (patientId && abnormalCount > 0) {
      db.prepare(
        "UPDATE patients SET reportFlag = 1, riskLevel = CASE WHEN riskLevel = 'normal' THEN 'watch' ELSE riskLevel END WHERE id = ?"
      ).run(patientId);
    }

    res.json({
      reportId: Number(info.lastInsertRowid),
      patientId,
      mode: "rules",
      summaryProvider,
      summary,
      friendlyOverview,
      abnormalCount,
      totalTests: results.length,
      sexUsedForRanges: patientSex,
      results,
      disclaimer: REPORT_DISCLAIMER,
    });
  } catch (err) {
    console.error("Report analyze error:", err.message);
    res.status(500).json({ error: "Could not analyze the report." });
  }
});

// GET /api/reports?patientId=1
// - Patients: ONLY their own reports (403 if they try to query another patientId).
// - Doctors: all reports, or filtered by ?patientId=.
router.get("/", requireAuth, (req, res) => {
  let rows;

  if (req.user.role === "patient") {
    if (req.query.patientId && Number(req.query.patientId) !== req.user.patientId) {
      return res.status(403).json({ error: "You can only view your own reports." });
    }
    rows = db
      .prepare("SELECT * FROM reports WHERE patientId = ? ORDER BY id DESC")
      .all(req.user.patientId);
  } else if (req.query.patientId) {
    const requestedId = Number(req.query.patientId);
    if (!Number.isInteger(requestedId) || requestedId <= 0) {
      return res.status(400).json({ error: "Invalid patient ID." });
    }
    rows = db
      .prepare("SELECT * FROM reports WHERE patientId = ? ORDER BY id DESC")
      .all(requestedId);
  } else {
    rows = db.prepare("SELECT * FROM reports ORDER BY id DESC").all();
  }

  res.json(
    rows.map((r) => ({
      id: r.id,
      patientId: r.patientId,
      summary: r.summary,
      abnormalCount: r.abnormalCount,
      results: JSON.parse(r.resultsJson),
      createdAt: r.createdAt,
    }))
  );
});

// GET /api/reports/:id/pdf
// Streams a downloadable PDF summary of a saved report.
// Doctors can download any report; patients can download ONLY their own.
router.get("/:id/pdf", requireAuth, (req, res) => {
  const reportId = Number(req.params.id);
  if (!Number.isInteger(reportId) || reportId <= 0) {
    return res.status(400).json({ error: "Invalid report ID." });
  }

  const row = db
    .prepare(
      `SELECT r.*, p.name AS patientName
       FROM reports r
       LEFT JOIN patients p ON p.id = r.patientId
       WHERE r.id = ?`
    )
    .get(reportId);

  if (!row) {
    return res.status(404).json({ error: "Report not found." });
  }

  if (req.user.role !== "doctor" && row.patientId !== req.user.patientId) {
    return res.status(403).json({ error: "You can only download your own reports." });
  }

  streamReportPdf(res, {
    report: {
      id: row.id,
      summary: row.summary,
      results: JSON.parse(row.resultsJson),
      createdAt: row.createdAt,
    },
    patientName: row.patientName,
  });
});

export default router;
