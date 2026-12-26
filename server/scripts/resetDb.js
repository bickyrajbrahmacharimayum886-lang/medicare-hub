// Deletes server/medicare.db (+ WAL/SHM files) and recreates it with fresh sample data.
// Run from server/:  npm run reset-db
// NOTE: Stop the running server first so SQLite doesn't hold a file lock on Windows.

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dbBase = path.join(__dirname, "..", "medicare.db");

for (const ext of ["", "-wal", "-shm"]) {
  const file = dbBase + ext;
  if (fs.existsSync(file)) {
    fs.unlinkSync(file);
    console.log(`Deleted ${path.basename(file)}`);
  }
}

// Re-import db.js so it recreates all tables and seeds sample patients, queue, and thresholds.
await import("../db.js");

console.log("\nDatabase reset complete with fresh sample patients, queue, and thresholds.");
console.log("Tip: run 'npm run seed:demo' if you also want the demo doctor & patient login accounts.");
