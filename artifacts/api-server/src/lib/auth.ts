import { createHmac, timingSafeEqual } from "node:crypto";
import type { Request, Response, NextFunction, RequestHandler } from "express";

// HAEAN OS — single-operator session gate.
//
// Credentials live in OPERATOR_USERNAME + OPERATOR_PASSWORD env secrets.
// The session is an HMAC-signed token stored in an HTTP-only cookie. We don't
// need a server-side store: the cookie *is* the session, since there's only
// ever one valid identity (the operator).

const COOKIE_NAME = "haean_session";
const COOKIE_MAX_AGE_MS = 1000 * 60 * 60 * 24 * 30; // 30 days

const SESSION_SECRET = process.env["SESSION_SECRET"] ?? "";
export const OPERATOR_USERNAME = process.env["OPERATOR_USERNAME"] ?? "";
const OPERATOR_PASSWORD = process.env["OPERATOR_PASSWORD"] ?? "";

export const authConfigured =
  Boolean(SESSION_SECRET) &&
  Boolean(OPERATOR_USERNAME) &&
  Boolean(OPERATOR_PASSWORD);

function hmac(input: string): Buffer {
  return createHmac("sha256", SESSION_SECRET).update(input).digest();
}

function sign(payload: string): string {
  return hmac(payload).toString("base64url");
}

// Token format: `${b64url(username)}.${issuedAtMs}.${sigB64url}`.
// Encoding the username avoids ambiguity if it contains "." (e.g. email-shaped
// operator IDs). The signature still covers the original payload.
export function makeSessionToken(username: string): string {
  const userPart = Buffer.from(username, "utf8").toString("base64url");
  const payload = `${userPart}.${Date.now()}`;
  return `${payload}.${sign(payload)}`;
}

export function verifySessionToken(token: string): { username: string } | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [userPart, issuedAtStr, sig] = parts;
  if (!userPart || !issuedAtStr || !sig) return null;
  const payload = `${userPart}.${issuedAtStr}`;
  const expected = sign(payload);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  const issuedAt = Number(issuedAtStr);
  if (!Number.isFinite(issuedAt)) return null;
  if (Date.now() - issuedAt > COOKIE_MAX_AGE_MS) return null;
  let username: string;
  try {
    username = Buffer.from(userPart, "base64url").toString("utf8");
  } catch {
    return null;
  }
  // Reject sessions issued for a different operator (e.g. credentials rotated).
  if (username !== OPERATOR_USERNAME) return null;
  return { username };
}

export function setSessionCookie(res: Response, token: string): void {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env["NODE_ENV"] === "production",
    sameSite: "lax",
    maxAge: COOKIE_MAX_AGE_MS,
    path: "/",
  });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(COOKIE_NAME, { path: "/" });
}

export function readSessionCookie(req: Request): { username: string } | null {
  const raw =
    (req as Request & { cookies?: Record<string, string> }).cookies?.[
      COOKIE_NAME
    ];
  if (!raw) return null;
  return verifySessionToken(raw);
}

// Constant-time credential comparison.
//
// We hash both the supplied AND the configured username/password with HMAC
// before comparing. That gives us:
//   1. Fixed-length buffers regardless of input length, so timingSafeEqual
//      works without a length pre-check (length-based timing leak gone).
//   2. The HMAC step itself takes ~constant time for short inputs, removing
//      the strcmp-style early-exit signal an attacker could otherwise probe.
// We also always compare BOTH username and password, never short-circuiting
// on a username mismatch.
export function checkOperatorCredentials(
  username: string,
  password: string,
): boolean {
  if (!authConfigured) return false;
  const userOk = timingSafeEqual(
    hmac(`u:${username}`),
    hmac(`u:${OPERATOR_USERNAME}`),
  );
  const passOk = timingSafeEqual(
    hmac(`p:${password}`),
    hmac(`p:${OPERATOR_PASSWORD}`),
  );
  return userOk && passOk;
}

// Routes that should remain accessible without a session, mounted at /api/*.
// Path is matched against `req.path` *after* the /api prefix is stripped.
const PUBLIC_PATHS: Array<string | RegExp> = [
  "/healthz",
  // Any /auth/* route is public so future additions (refresh, etc.) don't
  // need a corresponding allowlist edit.
  /^\/auth(\/|$)/,
  // VAPID public key is needed by the service worker before login (so the SW
  // can be ready when push permission is later granted). The key itself is
  // public information.
  "/push/vapid-public-key",
];

function isPublicApiPath(p: string): boolean {
  return PUBLIC_PATHS.some((rule) =>
    typeof rule === "string" ? rule === p : rule.test(p),
  );
}

export const requireAuth: RequestHandler = (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  // Skip when auth isn't configured at all (dev convenience: the operator
  // hasn't set OPERATOR_USERNAME/PASSWORD yet, so the gate should be off).
  if (!authConfigured) return next();

  if (isPublicApiPath(req.path)) return next();

  const session = readSessionCookie(req);
  if (!session) {
    return res
      .status(401)
      .json({ error: "인증이 필요합니다.", code: "UNAUTHENTICATED" });
  }
  // Surface session info on req for downstream handlers if needed.
  (req as Request & { session?: { username: string } }).session = session;
  next();
};
