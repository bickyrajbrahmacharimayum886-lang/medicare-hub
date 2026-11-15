import Database from "better-sqlite3";

const db = new Database("medicare.db");
db.pragma("journal_mode = WAL");

db.exec(`
  CREATE TABLE IF NOT EXISTS patients (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    age INTEGER,
    reportFlag INTEGER DEFAULT 0,
    riskLevel TEXT DEFAULT 'normal'
  );

  CREATE TABLE IF NOT EXISTS reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    patientId INTEGER,
    summary TEXT,
    abnormalCount INTEGER,
    resultsJson TEXT,
    createdAt TEXT DEFAULT CURRENT_TIMESTAMP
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
    timestamp TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS alerts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    patientId INTEGER,
    metric TEXT,
    value REAL,
    threshold REAL,
    severity TEXT,
    acknowledged INTEGER DEFAULT 0,
    createdAt TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS thresholds (
    metric TEXT PRIMARY KEY,
    min REAL,
    max REAL
  );

  CREATE TABLE IF NOT EXISTS queue (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    patientId INTEGER,
    patientName TEXT,
    reason TEXT,
    priority TEXT DEFAULT 'normal',
    status TEXT DEFAULT 'waiting',
    bookedAt TEXT DEFAULT CURRENT_TIMESTAMP
  );
`);

// Seed sample data only when the database is empty
const patientCount = db.prepare("SELECT COUNT(*) AS c FROM patients").get().c;
if (patientCount === 0) {
  const addPatient = db.prepare("INSERT INTO patients (name, age) VALUES (?, ?)");
  [
    ["Ravi Kumar", 54],
    ["Anita Sharma", 38],
    ["Mohan Das", 67],
    ["Priya Nair", 29],
    ["Suresh Rao", 45],
    ["Fatima Khan", 61],
  ].forEach(([name, age]) => addPatient.run(name, age));

  const addQueue = db.prepare(
    "INSERT INTO queue (patientId, patientName, reason, priority) VALUES (?, ?, ?, ?)"
  );
  addQueue.run(1, "Ravi Kumar", "Chest pain", "normal");
  addQueue.run(2, "Anita Sharma", "Fever and cough", "normal");
  addQueue.run(4, "Priya Nair", "Routine check-up", "normal");
}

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