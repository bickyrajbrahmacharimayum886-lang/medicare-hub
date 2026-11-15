import express from "express";
import multer from "multer";
import pdf from "pdf-parse/lib/pdf-parse.js";
import db from "./db.js";

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

// Each test: aliases to search for, normal range, and plain-language explanations
const TESTS = [
  {
    name: "Hemoglobin", unit: "g/dL", min: 12.0, max: 15.5,
    aliases: ["hemoglobin", "haemoglobin", "hb"],
    info: "Hemoglobin carries oxygen in your blood.",
    low: "A low value can cause tiredness and breathlessness, and may point to anemia.",
    high: "A high value can be linked to dehydration or low oxygen levels.",
  },
  {
    name: "WBC (White Blood Cells)", unit: "cells/uL", min: 4000, max: 11000,
    aliases: ["wbc", "white blood cell count", "white blood cells", "total leucocyte count", "tlc"],
    scale: true,
    info: "White blood cells help your body fight infection.",
    low: "A low count can mean a weaker defence against infections.",
    high: "A high count often appears with infection or inflammation.",
  },
  {
    name: "Platelets", unit: "cells/uL", min: 150000, max: 450000,
    aliases: ["platelet count", "platelets", "plt"],
    scale: true,
    info: "Platelets help your blood clot after an injury.",
    low: "A low count can cause easy bruising or bleeding.",
    high: "A high count can raise the chance of unwanted clots.",
  },
  {
    name: "Fasting Glucose", unit: "mg/dL", min: 70, max: 100,
    aliases: ["fasting glucose", "fasting blood sugar", "fbs", "glucose"],
    info: "Glucose is the sugar your body uses for energy.",
    low: "A low value can cause dizziness and shakiness.",
    high: "A high value can suggest pre-diabetes or diabetes.",
  },
  {
    name: "Total Cholesterol", unit: "mg/dL", min: 0, max: 200,
    aliases: ["total cholesterol"],
    info: "Cholesterol is a fatty substance in your blood.",
    low: "A low value is usually not a concern.",
    high: "A high value can raise the risk of heart disease over time.",
  },
  {
    name: "LDL Cholesterol", unit: "mg/dL", min: 0, max: 100,
    aliases: ["ldl cholesterol", "ldl"],
    info: "LDL is often called the 'bad' cholesterol.",
    low: "A low value is usually good.",
    high: "A high value can build up in blood vessels and raise heart risk.",
  },
  {
    name: "HDL Cholesterol", unit: "mg/dL", min: 40, max: 100,
    aliases: ["hdl cholesterol", "hdl"],
    info: "HDL is often called the 'good' cholesterol.",
    low: "A low value means less protection for your heart.",
    high: "A high value is generally considered protective.",
  },
  {
    name: "Triglycerides", unit: "mg/dL", min: 0, max: 150,
    aliases: ["triglycerides"],
    info: "Triglycerides are a type of fat in your blood.",
    low: "A low value is usually not a concern.",
    high: "A high value can raise the risk of heart disease and pancreatitis.",
  },
  {
    name: "Creatinine", unit: "mg/dL", min: 0.6, max: 1.3,
    aliases: ["serum creatinine", "creatinine"],
    info: "Creatinine is a waste product that your kidneys filter out.",
    low: "A low value is usually not a concern.",
    high: "A high value can suggest the kidneys are not filtering well.",
  },
];

function findValue(text, test) {
  for (const alias of test.aliases) {
    const pattern = alias.replace(/ /g, "\\s*");
    const re = new RegExp(`\\b${pattern}(?![a-z])[^0-9]{0,30}(\\d[\\d,]*(?:\\.\\d+)?)`, "i");
    const m = text.match(re);
    if (m) {
      let v = parseFloat(m[1].replace(/,/g, ""));
      // Some labs write 11.2 instead of 11200 (thousands)
      if (test.scale && v < 1000) v *= 1000;
      return v;
    }
  }
  return null;
}

function getStatus(value, test) {
  if (value < test.min) return value < test.min * 0.8 ? "critical" : "low";
  if (value > test.max) return value > test.max * 1.5 ? "critical" : "high";
  return "normal";
}

function analyzeText(text) {
  const results = [];
  for (const t of TESTS) {
    const value = findValue(text, t);
    if (value === null) continue;
    const status = getStatus(value, t);
    let explanation = t.info;
    if (status === "low" || (status === "critical" && value < t.min)) {
      explanation += " " + t.low;
    } else if (status === "high" || status === "critical") {
      explanation += " " + t.high;
    } else {
      explanation += " Your value is within the normal range.";
    }
    results.push({
      name: t.name,
      value,
      unit: t.unit,
      normalRange: `${t.min} - ${t.max}`,
      status,
      explanation,
    });
  }
  return results;
}

// POST /api/reports/analyze  (PDF file or pasted text)
router.post("/analyze", upload.single("file"), async (req, res) => {
  try {
    let text = req.body?.text || "";
    if (req.file) {
      const parsed = await pdf(req.file.buffer);
      text = parsed.text;
      console.log("PDF TEXT:", JSON.stringify(text.slice(0, 800)));
    }
    if (!text.trim()) {
      return res.status(400).json({
        error: "No readable text found. Upload a text-based PDF or paste the report text.",
      });
    }

    const results = analyzeText(text);
    if (results.length === 0) {
      return res.status(400).json({
        error: "No known lab values found in this report.",
      });
    }

    const abnormalCount = results.filter((r) => r.status !== "normal").length;
    const summary = `${abnormalCount} of ${results.length} values are outside the normal range.`;
    const patientId = req.body?.patientId ? Number(req.body.patientId) : null;

    const info = db
      .prepare(
        "INSERT INTO reports (patientId, summary, abnormalCount, resultsJson) VALUES (?, ?, ?, ?)"
      )
      .run(patientId, summary, abnormalCount, JSON.stringify(results));

    // Cross-module rule: abnormal report flags the patient
    if (patientId && abnormalCount > 0) {
      db.prepare(
        "UPDATE patients SET reportFlag = 1, riskLevel = CASE WHEN riskLevel = 'normal' THEN 'watch' ELSE riskLevel END WHERE id = ?"
      ).run(patientId);
    }

    res.json({
      reportId: info.lastInsertRowid,
      patientId,
      mode: "mock",
      summary,
      abnormalCount,
      results,
      disclaimer: "This is not medical advice. Please consult a doctor.",
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not analyze the report." });
  }
});

// GET /api/reports?patientId=1
router.get("/", (req, res) => {
  const rows = req.query.patientId
    ? db.prepare("SELECT * FROM reports WHERE patientId = ? ORDER BY id DESC").all(req.query.patientId)
    : db.prepare("SELECT * FROM reports ORDER BY id DESC").all();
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

export default router;