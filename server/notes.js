import express from "express";
import db from "./db.js";
import { requireAuth, requireRole } from "./middleware/auth.js";

const router = express.Router();

// All doctor-notes endpoints are restricted to authenticated doctors.
router.use(requireAuth, requireRole("doctor"));

// GET /api/notes?patientId=1
// Lists internal clinical notes for a specific patient, newest first.
router.get("/", (req, res) => {
  const patientId = Number(req.query.patientId);
  if (!Number.isInteger(patientId) || patientId <= 0) {
    return res.status(400).json({ error: "A valid patientId query parameter is required." });
  }

  const rows = db
    .prepare(
      `SELECT n.id, n.patientId, n.doctorId, n.text, n.createdAt, u.name AS doctorName
       FROM notes n
       JOIN users u ON u.id = n.doctorId
       WHERE n.patientId = ?
       ORDER BY n.id DESC`
    )
    .all(patientId);

  res.json(rows);
});

// POST /api/notes
// Creates a new doctor note attached to the logged-in doctor.
router.post("/", (req, res) => {
  const patientId = Number(req.body?.patientId);
  const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";

  if (!Number.isInteger(patientId) || patientId <= 0) {
    return res.status(400).json({ error: "A valid patientId is required." });
  }
  if (text.length < 2) {
    return res.status(400).json({ error: "Note text must be at least 2 characters." });
  }
  if (text.length > 1000) {
    return res.status(400).json({ error: "Note text cannot exceed 1000 characters." });
  }

  const patient = db.prepare("SELECT id FROM patients WHERE id = ?").get(patientId);
  if (!patient) {
    return res.status(404).json({ error: "Patient not found." });
  }

  const info = db
    .prepare("INSERT INTO notes (patientId, doctorId, text) VALUES (?, ?, ?)")
    .run(patientId, req.user.id, text);

  const created = db
    .prepare(
      `SELECT n.id, n.patientId, n.doctorId, n.text, n.createdAt, u.name AS doctorName
       FROM notes n
       JOIN users u ON u.id = n.doctorId
       WHERE n.id = ?`
    )
    .get(info.lastInsertRowid);

  res.status(201).json(created);
});

// DELETE /api/notes/:id
// Only the doctor who originally wrote a note may delete it.
router.delete("/:id", (req, res) => {
  const noteId = Number(req.params.id);
  if (!Number.isInteger(noteId) || noteId <= 0) {
    return res.status(400).json({ error: "Invalid note ID." });
  }

  const note = db.prepare("SELECT id, doctorId FROM notes WHERE id = ?").get(noteId);
  if (!note) {
    return res.status(404).json({ error: "Note not found." });
  }
  if (note.doctorId !== req.user.id) {
    return res.status(403).json({ error: "You can only delete notes that you wrote." });
  }

  db.prepare("DELETE FROM notes WHERE id = ?").run(noteId);
  res.json({ ok: true });
});

export default router;
