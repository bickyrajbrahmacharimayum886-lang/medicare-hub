import jwt from "jsonwebtoken";
import db from "../db.js";

// Name of the httpOnly cookie that holds the signed JWT session token.
export const COOKIE_NAME = "medicare_token";

// Read JWT_SECRET from environment variables. Never hardcode a fallback secret.
export function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.trim().length < 16) {
    throw new Error(
      "JWT_SECRET is missing or too short (minimum 16 characters). Copy server/.env.example to server/.env and set JWT_SECRET."
    );
  }
  return secret;
}

// Build a safe user object for API responses (never includes passwordHash).
export function getSafeUserById(userId) {
  const row = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.role, u.patientId, u.createdAt,
              p.age AS age, p.sex AS sex, p.riskLevel AS riskLevel, p.reportFlag AS reportFlag
       FROM users u
       LEFT JOIN patients p ON p.id = u.patientId
       WHERE u.id = ?`
    )
    .get(userId);

  if (!row) return null;

  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    patientId: row.patientId ?? null,
    age: row.age ?? null,
    sex: row.sex ?? "unspecified",
    riskLevel: row.riskLevel ?? null,
    reportFlag: row.patientId != null ? Boolean(row.reportFlag) : false,
    createdAt: row.createdAt,
  };
}

// Create a signed JWT containing only minimal user identity claims.
export function signAuthToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      role: user.role,
      patientId: user.patientId ?? null,
    },
    getJwtSecret(),
    { expiresIn: "7d" }
  );
}

// Attach the JWT as an httpOnly cookie so browser JavaScript cannot steal it (XSS defense).
// SameSite=Lax blocks most cross-site cookie sends (CSRF defense).
export function setAuthCookie(res, token) {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
  });
}

export function clearAuthCookie(res) {
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  });
}

// Middleware: requires a valid logged-in session. Attaches req.user.
export function requireAuth(req, res, next) {
  const token = req.cookies?.[COOKIE_NAME];
  if (!token) {
    return res.status(401).json({ error: "Please log in to continue." });
  }

  let payload;
  try {
    payload = jwt.verify(token, getJwtSecret());
  } catch {
    clearAuthCookie(res);
    return res.status(401).json({ error: "Your session expired. Please log in again." });
  }

  const user = getSafeUserById(Number(payload.sub));
  if (!user) {
    clearAuthCookie(res);
    return res.status(401).json({ error: "Account not found. Please log in again." });
  }

  req.user = user;
  next();
}

// Middleware factory: restricts a route to specific roles (e.g. requireRole("doctor")).
// Always use this AFTER requireAuth.
export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: "Please log in to continue." });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: "You do not have permission to perform this action.",
      });
    }
    next();
  };
}
