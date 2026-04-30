// URL safety helpers used by the command palette, notification dispatcher and
// watchlist UI. Treat every URL coming from the LLM, RSS feeds or external CVE
// sources as untrusted and reject anything that isn't plain http/https.

/**
 * Returns true if the input is a syntactically valid URL whose protocol is
 * http or https. Relative URLs are resolved against the current page.
 */
export function isSafeHttpUrl(u: string | undefined | null): boolean {
  if (!u || typeof u !== "string") return false;
  const trimmed = u.trim();
  if (!trimmed) return false;
  try {
    const url = new URL(trimmed, window.location.href);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Converts an in-app path like "/watchlist" into a fully-qualified same-origin
 * URL with the artifact's BASE_URL prefix applied. Pass-through for already-
 * absolute http(s) URLs. Returns null for unsafe / invalid input.
 */
export function toAbsoluteAppUrl(pathOrUrl: string): string | null {
  if (!pathOrUrl) return null;
  const trimmed = pathOrUrl.trim();
  // Already-absolute http(s) → pass through unchanged
  if (/^https?:\/\//i.test(trimmed)) {
    return isSafeHttpUrl(trimmed) ? trimmed : null;
  }
  // Reject other schemes (javascript:, data:, mailto:, etc.)
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) return null;
  try {
    const base = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
    const safe = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
    return new URL(`${base}${safe}`, window.location.origin).toString();
  } catch {
    return null;
  }
}

/**
 * Wraps window.open with the safe-URL guard and the secure rel attributes.
 * Returns true if the URL was opened.
 */
export function openExternal(u: string): boolean {
  if (!isSafeHttpUrl(u)) return false;
  window.open(u, "_blank", "noopener,noreferrer");
  return true;
}
