// Demo-only account seeder.
// Can be imported by server/index.js (auto-seeds on startup if users table is empty)
// or run directly via:  npm run seed:demo

import path from "path";
import { fileURLToPath } from "url";
import bcrypt from "bcryptjs";
import db from "../db.js";

const DEMO_DOCTOR = {
  name: "Dr. Meera Patel",
  email: "doctor@medicare.demo",
  password: "Doctor@1234",
};

const DEMO_PATIENT = {
  name: "Ravi Kumar",
  email: "patient@medicare.demo",
  password: "Patient@1234",
  age: 54,
  sex: "male",
};

export async function seedDemoAccounts({ onlyIfUsersEmpty = false, quiet = false } = {}) {
  if (onlyIfUsersEmpty) {
    const userCount = db.prepare("SELECT COUNT(*) AS c FROM users").get().c;
    if (userCount > 0) return false;
  }

  // 1. Demo Doctor
  const existingDoctor = db
    .prepare("SELECT id FROM users WHERE email = ?")
    .get(DEMO_DOCTOR.email);

  if (!existingDoctor) {
    const hash = await bcrypt.hash(DEMO_DOCTOR.password, 10);
    db.prepare(
      "INSERT INTO users (name, email, passwordHash, role, patientId) VALUES (?, ?, ?, 'doctor', NULL)"
    ).run(DEMO_DOCTOR.name, DEMO_DOCTOR.email, hash);
    if (!quiet) console.log(`Created demo doctor: ${DEMO_DOCTOR.email}`);
  } else if (!quiet) {
    console.log(`Demo doctor already exists: ${DEMO_DOCTOR.email}`);
  }

  // 2. Demo Patient (link to sample patient #1 Ravi Kumar if not yet linked)
  const existingPatientUser = db
    .prepare("SELECT id FROM users WHERE email = ?")
    .get(DEMO_PATIENT.email);

  if (!existingPatientUser) {
    const linked = db.prepare("SELECT id FROM users WHERE patientId = 1").get();
    let patientId = null;

    if (!linked) {
      const sample = db.prepare("SELECT id FROM patients WHERE id = 1").get();
      if (sample) patientId = sample.id;
    }

    if (!patientId) {
      const info = db
        .prepare("INSERT INTO patients (name, age, sex) VALUES (?, ?, ?)")
        .run(DEMO_PATIENT.name, DEMO_PATIENT.age, DEMO_PATIENT.sex);
      patientId = Number(info.lastInsertRowid);
    }

    const hash = await bcrypt.hash(DEMO_PATIENT.password, 10);
    db.prepare(
      "INSERT INTO users (name, email, passwordHash, role, patientId) VALUES (?, ?, ?, 'patient', ?)"
    ).run(DEMO_PATIENT.name, DEMO_PATIENT.email, hash, patientId);
    if (!quiet) console.log(`Created demo patient: ${DEMO_PATIENT.email} (patientId=${patientId})`);
  } else if (!quiet) {
    console.log(`Demo patient already exists: ${DEMO_PATIENT.email}`);
  }

  return true;
}

// Run when invoked directly from CLI (`node scripts/seedDemo.js`)
const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  seedDemoAccounts()
    .then(() => {
      console.log("\nDEMO ACCOUNTS ONLY (never use in production):");
      console.log(`  Doctor : ${DEMO_DOCTOR.email} / ${DEMO_DOCTOR.password}`);
      console.log(`  Patient: ${DEMO_PATIENT.email} / ${DEMO_PATIENT.password}`);
    })
    .catch((err) => {
      console.error("Failed to seed demo accounts:", err);
      process.exit(1);
    });
}
