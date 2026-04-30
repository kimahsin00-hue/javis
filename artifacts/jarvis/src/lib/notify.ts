// Browser notification helper. Uses ServiceWorker.showNotification when available
// (allows clickthrough handling and persistent notifications); otherwise falls
// back to plain window Notification.

import { isSafeHttpUrl, toAbsoluteAppUrl } from "./url-safe";

export type PermissionState = "default" | "granted" | "denied" | "unsupported";

export function getNotifPermission(): PermissionState {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  return Notification.permission as PermissionState;
}

export async function requestNotifPermission(): Promise<PermissionState> {
  if (!("Notification" in window)) return "unsupported";
  if (Notification.permission === "granted" || Notification.permission === "denied") {
    return Notification.permission as PermissionState;
  }
  try {
    const r = await Notification.requestPermission();
    return r as PermissionState;
  } catch {
    return "denied";
  }
}

export interface NotifyOptions {
  title: string;
  body?: string;
  /** URL to open on click (will be passed through ServiceWorker focus). */
  url?: string;
  /** Tag for de-duplication; same tag overwrites prior notification. */
  tag?: string;
  /** Optional icon URL. */
  icon?: string;
}

/**
 * Normalize a notification target URL into a fully-qualified safe URL.
 * - Absolute http(s) URLs pass through if valid.
 * - Relative/in-app paths are resolved against window.location with the
 *   artifact's BASE_URL prefix so the SW notificationclick handler navigates
 *   correctly even when the app is mounted under a sub-path.
 * - Anything else (javascript:, data:, mailto:, malformed) is rejected.
 */
function safeNotifUrl(u: string | undefined): string | null {
  if (!u) return null;
  if (/^https?:\/\//i.test(u)) return isSafeHttpUrl(u) ? u : null;
  return toAbsoluteAppUrl(u);
}

export async function notify(opts: NotifyOptions): Promise<boolean> {
  if (getNotifPermission() !== "granted") return false;
  const icon = opts.icon ?? "/favicon.svg";
  const url = safeNotifUrl(opts.url) ?? safeNotifUrl("/") ?? window.location.href;
  const data = { url };
  // Prefer SW-based notification (clickable, persists across tab close)
  try {
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === "function") {
        await reg.showNotification(opts.title, {
          body: opts.body,
          icon,
          tag: opts.tag,
          data,
        });
        return true;
      }
    }
  } catch {
    /* fall through to window.Notification */
  }
  try {
    const n = new Notification(opts.title, { body: opts.body, icon, tag: opts.tag });
    n.onclick = () => {
      window.focus();
      window.location.href = url;
    };
    return true;
  } catch {
    return false;
  }
}
