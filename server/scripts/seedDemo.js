// DEMO-ONLY seed script: creates one demo doctor account and one demo patient account.
// Run from server/:  npm run seed:demo
// Safe to run multiple times (skips accounts whose emails already exist).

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

async function seed() {
  // 1. Demo Doctor
  const existingDoctor = db
    .prepare("SELECT id FROM users WHERE email = ?")
    .get(DEMO_DOCTOR.email);

  if (existingDoctor) {
    console.log(`Demo doctor already exists: ${DEMO_DOCTOR.email}`);
  } else {
    const hash = await bcrypt.hash(DEMO_DOCTOR.password, 10);
    db.prepare(
      "INSERT INTO users (name, email, passwordHash, role, patientId) VALUES (?, ?, ?, 'doctor', NULL)"
    ).run(DEMO_DOCTOR.name, DEMO_DOCTOR.email, hash);
    console.log(`Created demo doctor: ${DEMO_DOCTOR.email}`);
  }

  // 2. Demo Patient (link to sample patient #1 Ravi Kumar if not yet linked)
  const existingPatientUser = db
    .prepare("SELECT id FROM users WHERE email = ?")
    .get(DEMO_PATIENT.email);

  if (existingPatientUser) {
    console.log(`Demo patient already exists: ${DEMO_PATIENT.email}`);
  } else {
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
    console.log(`Created demo patient: ${DEMO_PATIENT.email} (patientId=${patientId})`);
  }

  console.log("\nDEMO ACCOUNTS ONLY (never use in production):");
  console.log(`  Doctor : ${DEMO_DOCTOR.email} / ${DEMO_DOCTOR.password}`);
  console.log(`  Patient: ${DEMO_PATIENT.email} / ${DEMO_PATIENT.password}`);
}

seed().catch((err) => {
  console.error("Failed to seed demo accounts:", err);
  process.exit(1);
});
