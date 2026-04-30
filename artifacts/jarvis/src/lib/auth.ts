// Client-side auth helpers for the single-operator gate.

export interface AuthMeResponse {
  authenticated: boolean;
  username: string | null;
  gated: boolean;
}

export async function fetchAuthMe(): Promise<AuthMeResponse> {
  const res = await fetch("/api/auth/me", {
    credentials: "include",
    cache: "no-store",
  });
  if (!res.ok) throw new Error("auth probe failed");
  return res.json();
}

export async function loginOperator(
  username: string,
  password: string,
): Promise<{ ok: boolean; error?: string; retryAfter?: number }> {
  const res = await fetch("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ username, password }),
  });
  if (res.ok) return { ok: true };
  let payload: { error?: string; retryAfter?: number } = {};
  try {
    payload = await res.json();
  } catch {
    /* ignore */
  }
  return {
    ok: false,
    error: payload.error || `로그인 실패 (${res.status})`,
    retryAfter: payload.retryAfter,
  };
}

export async function logoutOperator(): Promise<void> {
  await fetch("/api/auth/logout", {
    method: "POST",
    credentials: "include",
  }).catch(() => null);
}
