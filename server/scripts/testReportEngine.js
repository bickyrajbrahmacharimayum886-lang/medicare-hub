// Standalone test script for the 55-test rule-based report engine.
// Run from server/:  npm run test:reports

import assert from "node:assert/strict";
import { REFERENCE_RANGES } from "../data/referenceRanges.js";
import { analyzeReportText } from "../services/reportEngine.js";

function find(results, id) {
  return results.find((r) => r.id === id);
}

console.log(`Loaded ${REFERENCE_RANGES.length} lab tests in referenceRanges.js\n`);
assert.ok(REFERENCE_RANGES.length >= 40 && REFERENCE_RANGES.length <= 60, "Expected 40-60 tests");

// Test 1: Messy pdf-parse output with missing spaces & glued units
const messyPdfText = `
  COMPLETE BLOOD COUNT & METABOLIC PANEL
  Hemoglobin10.2g/dL12.0-15.5
  WBC12.5K/uL
  Platelets2.2lakh
  FastingGlucose182mg/dL70-99
  HbA1c7.8%4.0-5.6
  VitaminB12185pg/mL200-900
  VitaminD22ng/mL30-100
`;
const r1 = analyzeReportText(messyPdfText, { sex: "female" });
console.log("Case 1 (Missing spaces / pdf-parse quirk):", r1.map((x) => `${x.id}=${x.value}${x.unit}(${x.status})`).join(", "));
assert.equal(find(r1, "hemoglobin")?.value, 10.2);
assert.equal(find(r1, "hemoglobin")?.status, "low");
assert.equal(find(r1, "wbc")?.value, 12500);
assert.equal(find(r1, "platelets")?.value, 220000);
assert.equal(find(r1, "fasting_glucose")?.value, 182);
assert.equal(find(r1, "fasting_glucose")?.status, "high");
assert.equal(find(r1, "hba1c")?.value, 7.8);
assert.equal(find(r1, "vitamin_b12")?.value, 185);
assert.equal(find(r1, "vitamin_d")?.value, 22);

// Test 2: Table layout, next-line values, dot leaders, decimal comma, reference ranges to ignore
const tableText = `
  Test Name             | Result      | Unit      | Ref Range
  Total Cholesterol     | 242         | mg/dL     | 125 - 200
  LDL Cholesterol       | 158         | mg/dL     | 0 - 100
  HDL Cholesterol       | 36          | mg/dL     | 40 - 100
  Non-HDL Cholesterol   | 206         | mg/dL     | 0 - 130
  Triglycerides         | 195         | mg/dL     | 0 - 150
  Hemoglobin            (13.5-17.5) 10,2 g/dL
  Serum Creatinine
  1.6 mg/dL (0.6 - 1.3)
  TSH ................... 6.8 uIU/mL (0.4 - 4.5)
  Direct Bilirubin      | 0.5         | mg/dL     | 0.0 - 0.3
  Total Bilirubin       | 1.8         | mg/dL     | 0.1 - 1.2
`;
const r2 = analyzeReportText(tableText, { sex: "male" });
console.log("Case 2 (Tables / ranges / decimal comma):", r2.map((x) => `${x.id}=${x.value}${x.unit}(${x.status})`).join(", "));
assert.equal(find(r2, "total_cholesterol")?.value, 242);
assert.equal(find(r2, "ldl")?.value, 158);
assert.equal(find(r2, "hdl")?.value, 36);
assert.equal(find(r2, "non_hdl")?.value, 206);
assert.equal(find(r2, "hemoglobin")?.value, 10.2);
assert.equal(find(r2, "creatinine")?.value, 1.6);
assert.equal(find(r2, "tsh")?.value, 6.8);
assert.equal(find(r2, "direct_bilirubin")?.value, 0.5);
assert.equal(find(r2, "total_bilirubin")?.value, 1.8);

// Test 3: Unit normalization (mmol/L, umol/L, g/L)
const unitText = `
  Fasting Glucose: 9.5 mmol/L
  Creatinine: 132 umol/L
  Albumin: 31 g/L
  Serum Sodium: 139 mmol/L
  Serum Potassium: 6.2 mmol/L
`;
const r3 = analyzeReportText(unitText);
console.log("Case 3 (Unit conversions):", r3.map((x) => `${x.id}=${x.value}${x.unit}(${x.status})`).join(", "));
assert.ok(find(r3, "fasting_glucose")?.value >= 170 && find(r3, "fasting_glucose")?.value <= 172);
assert.ok(find(r3, "creatinine")?.value >= 1.45 && find(r3, "creatinine")?.value <= 1.55);
assert.equal(find(r3, "albumin")?.value, 3.1);
assert.equal(find(r3, "albumin")?.status, "low");
assert.equal(find(r3, "potassium")?.status, "critical");

// Test 4: Sex-specific ranges (Hemoglobin 12.5 g/dL)
const femaleHb = find(analyzeReportText("Hemoglobin 12.5 g/dL", { sex: "female" }), "hemoglobin");
const maleHb = find(analyzeReportText("Hemoglobin 12.5 g/dL", { sex: "male" }), "hemoglobin");
console.log(`Case 4 (Sex-specific Hb 12.5): female=${femaleHb.status} (${femaleHb.normalRange}), male=${maleHb.status} (${maleHb.normalRange})`);
assert.equal(femaleHb.status, "normal");
assert.equal(maleHb.status, "low");

// Test 5: Thyroid tests with digits in their names (must NOT grab 3 or 4!)
const thyroidText = `
  Free T3: 3.1 pg/mL
  Total T3: 112 ng/dL
  Free T4: 1.2 ng/dL
  Total T4: 8.4 ug/dL
  CRP: 14.2 mg/L
  ALT (SGPT): 78 U/L
  AST (SGOT): 52 U/L
  Ferritin: 11 ng/mL
`;
const r5 = analyzeReportText(thyroidText, { sex: "female" });
console.log("Case 5 (T3/T4/Liver/CRP/Ferritin):", r5.map((x) => `${x.id}=${x.value}${x.unit}(${x.status})`).join(", "));
assert.equal(find(r5, "free_t3")?.value, 3.1);
assert.equal(find(r5, "total_t3")?.value, 112);
assert.equal(find(r5, "free_t4")?.value, 1.2);
assert.equal(find(r5, "total_t4")?.value, 8.4);
assert.equal(find(r5, "crp")?.value, 14.2);
assert.equal(find(r5, "crp")?.status, "high");
assert.equal(find(r5, "alt")?.value, 78);
assert.equal(find(r5, "ast")?.value, 52);
assert.equal(find(r5, "ferritin")?.value, 11);
assert.equal(find(r5, "ferritin")?.status, "low");

console.log("\nALL REPORT ENGINE TESTS PASSED!");
