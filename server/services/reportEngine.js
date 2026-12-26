import { REFERENCE_RANGES, REPORT_DISCLAIMER } from "../data/referenceRanges.js";

// Normalize known unit spellings to lowercase keys used in referenceRanges.js
function normalizeUnitToken(raw) {
  if (!raw) return "";
  return raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/µ/g, "u")
    .replace(/μ/g, "u")
    .replace(/ui\/?l/g, "u/l")
    .replace(/miu\/ml|uiu\/ml|mu\/l/g, "uiu/ml")
    .replace(/mg\/100ml/g, "mg/dl")
    .replace(/gm\/dl/g, "g/dl")
    .replace(/gm\/l/g, "g/l")
    .replace(/mcg\/dl/g, "ug/dl")
    .replace(/mm\/h(r|our)?/g, "mm/hr")
    .replace(/cells\/cumm|\/cumm|\/mm3/g, "cells/ul");
}

// Parse numbers safely, supporting:
//  - thousands commas:  "12,500"  -> 12500
//  - decimal commas:    "10,2"    -> 10.2  (European/Indian lab style)
//  - standard decimals: "10.2"    -> 10.2
function parseLabNumber(raw) {
  const cleaned = raw.trim();
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(cleaned)) {
    return parseFloat(cleaned.replace(/,/g, ""));
  }
  if (/^\d+,\d{1,2}$/.test(cleaned)) {
    return parseFloat(cleaned.replace(",", "."));
  }
  return parseFloat(cleaned.replace(/,/g, ""));
}

// Check if a numeric match looks like the START of a printed reference range
// (e.g. "12.0 - 15.5", "12.0–15.5", "12.0 to 15.5"). If so, skip it!
function isPartOfRange(text, matchStart, matchEnd) {
  const before = text.slice(Math.max(0, matchStart - 10), matchStart);
  const after = text.slice(matchEnd, Math.min(text.length, matchEnd + 15));

  // If preceded by "<", ">", "≤", "≥", or hyphen directly after another number, it's likely a bound/range.
  if (/[<>≤≥]\s*$/.test(before)) return true;
  if (/\d\s*[-–—]\s*$/.test(before)) return true;
  // If immediately followed by "- 15.5" or "to 15.5", it's the lower bound of a reference range.
  if (/^\s*(?:[-–—]|to\b)\s*\d/i.test(after)) return true;

  return false;
}

// Turn an alias like "fasting glucose" into a regex allowing optional whitespace
// between words (handles pdf-parse removing spaces like "FastingGlucose182mg/dL").
function buildAliasRegex(alias) {
  const escaped = alias
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    .replace(/\s+/g, "\\s*")
    .replace(/-/g, "[-\\s]*");

  // Left boundary: avoid matching inside another word (e.g. "hb" inside "hba1c",
  // "t3" inside "ft3", or "hdl" inside "non-hdl").
  // Allow camelCase/missing-space right boundary before a digit (e.g. "Glucose182").
  const left = "(?<![a-zA-Z0-9-])";
  const right = "(?![a-zA-Z])";
  return new RegExp(`${left}${escaped}${right}`, "gi");
}

// Flatten and compile ALL (test, alias) pairs sorted globally by alias length DESC.
// That guarantees longer, specific names always claim text before short generic names:
//   - "LDL Cholesterol" beats "Cholesterol"
//   - "Direct Bilirubin" beats "Bilirubin"
//   - "Free T3" beats "T3"
//   - "Non-HDL Cholesterol" beats "HDL"
const GLOBAL_ALIAS_MATCHERS = REFERENCE_RANGES.flatMap((test) =>
  test.aliases.map((alias) => ({
    test,
    alias,
    re: buildAliasRegex(alias),
  }))
).sort((a, b) => b.alias.length - a.alias.length);

// Look for the first valid numeric reading shortly AFTER an alias match.
// Handles:
//   - "Hemoglobin 10.2 g/dL"
//   - "Hemoglobin10.2g/dL" (missing spaces)
//   - "Serum Creatinine\n1.6 mg/dL" (next line)
//   - "TSH ........ 6.8 uIU/mL" (dot leaders)
//   - "Sodium | 139 | mmol/L | 136 - 145" (table layout)
//   - Ignores parenthetical hints like "(12.0 - 15.5)" before the real value.
function extractMeasurement(text, aliasEnd) {
  const window = text.slice(aliasEnd, aliasEnd + 90);
  // Strip leading parenthetical reference hint like "(Ref: 12-16)" or "(13.5-17.5)"
  const candidateRegex = /(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:[.,]\d+)?)/g;

  let m;
  while ((m = candidateRegex.exec(window)) !== null) {
    const absStart = aliasEnd + m.index;
    const absEnd = absStart + m[0].length;
    const between = window.slice(0, m.index);

    // Stop if we crossed more than 2 blank lines (likely a totally different test section)
    if ((between.match(/\n/g) || []).length > 2) return null;

    // Skip if this number sits inside "(...)" containing a range like "(12-16)"
    const lastOpen = between.lastIndexOf("(");
    const lastClose = between.lastIndexOf(")");
    if (lastOpen > lastClose && /\d\s*[-–—]/.test(window.slice(lastOpen, lastOpen + 25))) {
      continue;
    }

    // Skip if this number is clearly a reference range (e.g. "12.0 - 15.5" or "< 200")
    if (isPartOfRange(text, absStart, absEnd)) {
      continue;
    }

    const rawNum = m[0];
    const value = parseLabNumber(rawNum);
    if (!Number.isFinite(value)) continue;

    // Peek immediately after the number for a unit token (e.g. "mg/dL", "mmol/L", "lakh", "K/uL")
    const afterText = text.slice(absEnd, absEnd + 24);
    const unitMatch = afterText.match(
      /^\s*(lakh|lakhs|lac|x\s*10\^?3|10\^3|k\/u?l|thousand|thou|mmol\/l|umol\/l|µmol\/l|μmol\/l|nmol\/l|pmol\/l|mg\/100ml|mg\/dl|mg\/l|gm\/dl|g\/dl|gm\/l|g\/l|ug\/dl|mcg\/dl|ng\/dl|ng\/ml|pg\/ml|uiu\/ml|miu\/l|mu\/l|u\/l|iu\/l|cells\/ul|cells\/cumm|\/cumm|\/mm3|mm\/hr|mm\/h|fl|pg|%)/i
    );

    const rawUnit = unitMatch ? unitMatch[1] : "";
    return { value, rawUnit, spanStart: absStart, spanEnd: absEnd };
  }
  return null;
}

// Convert units to the test's canonical unit when possible.
function normalizeValue(value, rawUnit, test) {
  let v = value;
  let convertedFrom = null;
  const uKey = normalizeUnitToken(rawUnit);

  // Handle common Indian/international shorthand for WBC & Platelets
  if (test.scale === "platelets") {
    if (/lakh|lac/.test(uKey)) {
      v = v * 100000;
      convertedFrom = rawUnit;
    } else if (/10\^3|k\/ul|thou/.test(uKey) || (v > 0 && v < 1000)) {
      v = v < 10 ? v * 100000 : v * 1000;
      convertedFrom = rawUnit || "thousands";
    }
  } else if (test.scale === "wbc") {
    if (/10\^3|k\/ul|thou/.test(uKey) || (v > 0 && v < 100)) {
      v = v * 1000;
      convertedFrom = rawUnit || "thousands";
    }
  }

  // Handle explicit unit conversions (mmol/L -> mg/dL, umol/L -> mg/dL, g/L -> g/dL, etc.)
  if (test.conversions && uKey && test.conversions[uKey]) {
    v = v * test.conversions[uKey].factor;
    convertedFrom = rawUnit;
  }

  // Round cleanly based on magnitude
  const rounded = Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 100) / 100;
  return { value: rounded, convertedFrom };
}

function resolveRange(test, sex) {
  const s = (sex || "").toLowerCase();
  if (s === "male" && test.range.male) {
    return { bounds: test.range.male, basis: "male" };
  }
  if (s === "female" && test.range.female) {
    return { bounds: test.range.female, basis: "female" };
  }
  return { bounds: test.range.default, basis: "general adult" };
}

function classifyStatus(value, test, bounds) {
  const [min, max] = bounds;

  if (test.criticalLow !== undefined && value <= test.criticalLow) return "critical";
  if (test.criticalHigh !== undefined && value >= test.criticalHigh) return "critical";

  if (value < min) {
    // Fallback critical rule when no explicit criticalLow is defined
    if (test.criticalLow === undefined && min > 0 && value < min * 0.7) return "critical";
    return "low";
  }
  if (value > max) {
    if (test.criticalHigh === undefined && max > 0 && value > max * 1.8) return "critical";
    return "high";
  }
  return "normal";
}

// Helper to check if a character index overlaps any already-claimed text span.
function overlapsClaimed(start, end, claimed) {
  return claimed.some(([s, e]) => start < e && end > s);
}

/**
 * Analyze raw lab report text using our 55-test rule-based engine.
 * @param {string} rawText - Extracted PDF text or user-pasted text
 * @param {{ sex?: string }} options - Optional patient metadata (used for sex-specific ranges)
 */
export function analyzeReportText(rawText, { sex = "unspecified" } = {}) {
  // Normalize Windows line endings and collapse weird non-breaking spaces
  const text = (rawText || "")
    .replace(/\r\n/g, "\n")
    .replace(/\u00a0/g, " ")
    .replace(/[–—]/g, "-");

  const results = [];
  const claimedSpans = [];
  const matchedTestIds = new Set();

  for (const { test, re } of GLOBAL_ALIAS_MATCHERS) {
    if (matchedTestIds.has(test.id)) continue;

    re.lastIndex = 0;
    let aliasMatch;
    while ((aliasMatch = re.exec(text)) !== null) {
      const aliasStart = aliasMatch.index;
      const aliasEnd = aliasStart + aliasMatch[0].length;

      // Avoid double-matching a sub-word of an already claimed label
      if (overlapsClaimed(aliasStart, aliasEnd, claimedSpans)) continue;

      const extraction = extractMeasurement(text, aliasEnd);
      if (!extraction || overlapsClaimed(extraction.spanStart, extraction.spanEnd, claimedSpans)) {
        continue;
      }

      matchedTestIds.add(test.id);
      claimedSpans.push([aliasStart, aliasEnd]);
      claimedSpans.push([extraction.spanStart, extraction.spanEnd]);

      const { value, convertedFrom } = normalizeValue(extraction.value, extraction.rawUnit, test);
      const { bounds, basis } = resolveRange(test, sex);
      const [min, max] = bounds;
      const status = classifyStatus(value, test, bounds);

      let explanation = test.info;
      if (status === "low" || (status === "critical" && value < min)) {
        explanation += " " + test.low;
      } else if (status === "high" || status === "critical") {
        explanation += " " + test.high;
      } else {
        explanation += " Your value is within the normal range.";
      }

      results.push({
        id: test.id,
        name: test.name,
        category: test.category,
        value,
        unit: test.unit,
        normalRange: `${min} - ${max}`,
        rangeBasis: basis,
        status,
        explanation,
        ...(convertedFrom ? { convertedFrom } : {}),
      });
      break;
    }
  }

  // Keep output grouped neatly in catalog order (CBC -> Blood Sugar -> Lipids -> ...)
  const orderIndex = new Map(REFERENCE_RANGES.map((t, i) => [t.id, i]));
  results.sort((a, b) => (orderIndex.get(a.id) ?? 999) - (orderIndex.get(b.id) ?? 999));

  return results;
}

export { REPORT_DISCLAIMER };
