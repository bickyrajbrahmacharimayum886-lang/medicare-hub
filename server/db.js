import Database from "better-sqlite3";
import path from "path";
import { fileURLToPath } from "url";

// Always store medicare.db inside the server/ folder by default,
// or use DB_PATH if provided (helpful for persistent disks or isolated tests).
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dbPath = process.env.DB_PATH || path.join(__dirname, "medicare.db");

const db = new Database(dbPath);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

// Helper: safely add a new column to an existing table without losing data.
function ensureColumn(table, column, definition) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all();
  const exists = columns.some((c) => c.name === column);
  if (!exists) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

// Create all core tables if they do not exist yet.
db.exec(`
  CREATE TABLE IF NOT EXISTS patients (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    age INTEGER,
    sex TEXT DEFAULT 'unspecified',
    reportFlag INTEGER DEFAULT 0,
    riskLevel TEXT DEFAULT 'normal'
  );

  -- Real user accounts for authentication & authorization.
  -- Patients link to a row in "patients" via patientId.
  -- Doctors have patientId = NULL.
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    passwordHash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('patient', 'doctor')),
    patientId INTEGER,
    createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (patientId) REFERENCES patients(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    patientId INTEGER,
    summary TEXT,
    abnormalCount INTEGER,
    resultsJson TEXT,
    createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (patientId) REFERENCES patients(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS vitals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    patientId INTEGER,
    heartRate INTEGER,
    spo2 INTEGER,
    systolic INTEGER,
    diastolic INTEGER,
    temperature REAL,
    status TEXT DEFAULT 'normal',
    timestamp TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (patientId) REFERENCES patients(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS alerts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    patientId INTEGER,
    metric TEXT,
    value REAL,
    threshold REAL,
    severity TEXT,
    acknowledged INTEGER DEFAULT 0,
    createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (patientId) REFERENCES patients(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS thresholds (
    metric TEXT PRIMARY KEY,
    min REAL,
    max REAL
  );

  CREATE TABLE IF NOT EXISTS queue (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    patientId INTEGER,
    doctorId INTEGER,
    patientName TEXT,
    reason TEXT,
    priority TEXT DEFAULT 'normal',
    status TEXT DEFAULT 'waiting',
    bookedAt TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (patientId) REFERENCES patients(id) ON DELETE SET NULL,
    FOREIGN KEY (doctorId) REFERENCES users(id) ON DELETE SET NULL
  );

  -- Internal clinical notes written by doctors about a patient.
  CREATE TABLE IF NOT EXISTS notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    patientId INTEGER NOT NULL,
    doctorId INTEGER NOT NULL,
    text TEXT NOT NULL,
    createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (patientId) REFERENCES patients(id) ON DELETE CASCADE,
    FOREIGN KEY (doctorId) REFERENCES users(id) ON DELETE CASCADE
  );
`);

// Upgrade older databases created before these columns existed.
ensureColumn("patients", "sex", "TEXT DEFAULT 'unspecified'");
ensureColumn("queue", "doctorId", "INTEGER");

// Seed sample patients and queue entries only when the database is empty.
const patientCount = db.prepare("SELECT COUNT(*) AS c FROM patients").get().c;
if (patientCount === 0) {
  const addPatient = db.prepare("INSERT INTO patients (name, age, sex) VALUES (?, ?, ?)");
  [
    ["Ravi Kumar", 54, "male"],
    ["Anita Sharma", 38, "female"],
    ["Mohan Das", 67, "male"],
    ["Priya Nair", 29, "female"],
    ["Suresh Rao", 45, "male"],
    ["Fatima Khan", 61, "female"],
  ].forEach(([name, age, sex]) => addPatient.run(name, age, sex));

  const addQueue = db.prepare(
    "INSERT INTO queue (patientId, patientName, reason, priority) VALUES (?, ?, ?, ?)"
  );
  addQueue.run(1, "Ravi Kumar", "Chest pain", "urgent");
  addQueue.run(2, "Anita Sharma", "Fever and cough", "normal");
  addQueue.run(4, "Priya Nair", "Routine check-up", "normal");
}

// Seed default vital-sign alert thresholds only when empty.
const thresholdCount = db.prepare("SELECT COUNT(*) AS c FROM thresholds").get().c;
if (thresholdCount === 0) {
  const addThreshold = db.prepare(
    "INSERT INTO thresholds (metric, min, max) VALUES (?, ?, ?)"
  );
  addThreshold.run("heartRate", 50, 110);
  addThreshold.run("spo2", 94, null);
  addThreshold.run("systolic", null, 140);
  addThreshold.run("temperature", null, 38.0);
}

export default db;
