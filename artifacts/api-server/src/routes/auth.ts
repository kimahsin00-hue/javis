import { Router, type IRouter } from "express";
import {
  authConfigured,
  checkOperatorCredentials,
  clearSessionCookie,
  makeSessionToken,
  readSessionCookie,
  setSessionCookie,
} from "../lib/auth";

const router: IRouter = Router();

// Lightweight rate limiter so brute force on /login is hard. Per-IP, in-memory.
const loginAttempts = new Map<
  string,
  { count: number; firstAttemptAt: number; lockedUntil: number }
>();
const WINDOW_MS = 15 * 60 * 1000; // 15 min
const MAX_ATTEMPTS = 8;
const LOCKOUT_MS = 15 * 60 * 1000;
// Prevent unbounded growth from many unique IPs (DoS via memory).
const MAX_ENTRIES = 10_000;

function ipOf(req: { ip?: string; socket?: { remoteAddress?: string } }): string {
  return (
    req.ip ||
    (req.socket && req.socket.remoteAddress) ||
    "unknown"
  );
}

function pruneExpired(now: number): void {
  for (const [ip, entry] of loginAttempts) {
    const expired =
      entry.lockedUntil <= now && now - entry.firstAttemptAt >= WINDOW_MS;
    if (expired) loginAttempts.delete(ip);
  }
  // Hard cap as a last-resort guard. If still over the cap, drop oldest.
  if (loginAttempts.size > MAX_ENTRIES) {
    const overflow = loginAttempts.size - MAX_ENTRIES;
    const it = loginAttempts.keys();
    for (let i = 0; i < overflow; i++) {
      const k = it.next().value;
      if (k !== undefined) loginAttempts.delete(k);
    }
  }
}

router.get("/status", (_req, res) => {
  res.json({ authConfigured });
});

router.get("/me", (req, res) => {
  if (!authConfigured) {
    // No gate configured → treat as anonymous-but-allowed.
    return res.json({ authenticated: true, username: null, gated: false });
  }
  const session = readSessionCookie(req);
  if (!session) {
    return res.json({ authenticated: false, username: null, gated: true });
  }
  res.json({ authenticated: true, username: session.username, gated: true });
});

router.post("/login", (req, res) => {
  if (!authConfigured) {
    return res
      .status(503)
      .json({ error: "운영자 계정이 설정되지 않았습니다." });
  }
  const ip = ipOf(req);
  const now = Date.now();
  pruneExpired(now);
  const entry = loginAttempts.get(ip);
  if (entry && entry.lockedUntil > now) {
    const remaining = Math.ceil((entry.lockedUntil - now) / 1000);
    return res.status(429).json({
      error: `너무 많은 시도. ${remaining}초 후 다시 시도하세요.`,
      retryAfter: remaining,
    });
  }

  const body = (req.body ?? {}) as { username?: unknown; password?: unknown };
  const username = typeof body.username === "string" ? body.username : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!username || !password) {
    return res
      .status(400)
      .json({ error: "사용자명과 비밀번호를 모두 입력하세요." });
  }

  const ok = checkOperatorCredentials(username, password);
  if (!ok) {
    const next = entry && now - entry.firstAttemptAt < WINDOW_MS
      ? { ...entry, count: entry.count + 1 }
      : { count: 1, firstAttemptAt: now, lockedUntil: 0 };
    if (next.count >= MAX_ATTEMPTS) {
      next.lockedUntil = now + LOCKOUT_MS;
    }
    loginAttempts.set(ip, next);
    return res
      .status(401)
      .json({ error: "사용자명 또는 비밀번호가 올바르지 않습니다." });
  }

  loginAttempts.delete(ip);
  const token = makeSessionToken(username);
  setSessionCookie(res, token);
  res.json({ ok: true, username });
});

router.post("/logout", (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

export default router;
