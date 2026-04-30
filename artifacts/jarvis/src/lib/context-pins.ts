// Context pins are now server-backed for multi-device sync.
// localStorage is kept as an offline cache (read on first paint to avoid empty
// flash before the server fetch resolves). On the first server load after this
// migration we push any local pins that the server has not seen.

const LEGACY_KEY = "zeze1.context-pins.v1";
const CACHE_KEY = "zeze1.context-pins.cache.v2";
const MIGRATED_KEY = "zeze1.context-pins.migrated.v1";
const MAX = 20;

export interface ContextPin {
  id: number | string;
  text: string;
  createdAt: string;
  // Legacy local pins had separate label/value; kept optional for backward shape.
  label?: string;
  value?: string;
}

interface ServerPin {
  id: number;
  text: string;
  createdAt: string;
}

function readCache(): ContextPin[] {
  // Try v2 cache first, then fall back to legacy v1 shape.
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.slice(0, MAX);
    }
  } catch {
    /* ignore */
  }
  try {
    const raw = localStorage.getItem(LEGACY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (p) =>
          p && typeof p.id !== "undefined" && (p.text || p.label || p.value),
      )
      .slice(0, MAX)
      .map((p: any) => ({
        id: String(p.id),
        text: String(p.text ?? `${p.label ?? ""}: ${p.value ?? ""}`).slice(0, 256),
        createdAt:
          typeof p.createdAt === "string" ? p.createdAt : new Date().toISOString(),
      }));
  } catch {
    return [];
  }
}

function writeCache(pins: ContextPin[]): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(pins.slice(0, MAX)));
  } catch {
    /* quota */
  }
}

async function migrateLegacyOnce(): Promise<void> {
  try {
    if (localStorage.getItem(MIGRATED_KEY) === "1") return;
    const raw = localStorage.getItem(LEGACY_KEY);
    if (!raw) {
      // Nothing to migrate — mark done so we don't keep checking.
      localStorage.setItem(MIGRATED_KEY, "1");
      return;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      localStorage.setItem(MIGRATED_KEY, "1");
      return;
    }
    // Push oldest-first; only mark migrated once *every* POST succeeds so
    // offline / server-down first runs can retry on the next load.
    let allOk = true;
    for (const p of parsed.slice(0, MAX).reverse()) {
      const text =
        typeof p.text === "string"
          ? p.text
          : `${p.label ?? ""}: ${p.value ?? ""}`;
      const trimmed = String(text).trim().slice(0, 256);
      if (!trimmed) continue;
      try {
        const res = await fetch("/api/sync/context-pins", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: trimmed }),
        });
        if (!res.ok) {
          allOk = false;
          break;
        }
      } catch {
        allOk = false;
        break;
      }
    }
    if (allOk) localStorage.setItem(MIGRATED_KEY, "1");
  } catch {
    /* ignore migration errors — will retry next load */
  }
}

export async function loadPins(): Promise<ContextPin[]> {
  await migrateLegacyOnce();
  try {
    const res = await fetch("/api/sync/context-pins");
    if (!res.ok) throw new Error("fetch failed");
    const list = (await res.json()) as ServerPin[];
    const pins: ContextPin[] = list.map((p) => ({
      id: p.id,
      text: p.text,
      createdAt: p.createdAt,
    }));
    writeCache(pins);
    return pins;
  } catch {
    return readCache();
  }
}

export function loadPinsCached(): ContextPin[] {
  return readCache();
}

export async function addPin(text: string): Promise<ContextPin[]> {
  const trimmed = text.trim().slice(0, 256);
  if (!trimmed) return loadPins();
  try {
    const res = await fetch("/api/sync/context-pins", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: trimmed }),
    });
    if (res.ok) return loadPins();
  } catch {
    /* fall through to local-only update */
  }
  // Offline / failed: optimistically prepend to the cache so the UI feels
  // responsive. The next successful loadPins() call will reconcile.
  const prev = readCache();
  const optimistic: ContextPin = {
    id: `local-${Date.now()}`,
    text: trimmed,
    createdAt: new Date().toISOString(),
  };
  const next = [optimistic, ...prev].slice(0, MAX);
  writeCache(next);
  return next;
}

export async function removePin(id: number | string): Promise<ContextPin[]> {
  try {
    const res = await fetch(`/api/sync/context-pins/${id}`, { method: "DELETE" });
    if (res.ok) return loadPins();
  } catch {
    /* fall through */
  }
  // Offline: drop from the cache so the UI updates immediately.
  const next = readCache().filter((p) => String(p.id) !== String(id));
  writeCache(next);
  return next;
}

// Synchronous accessor for chat pre-amble: read freshest cache (which loadPins
// keeps warm). Returning an empty string is safe (no hint injected).
export function pinsAsContextLine(): string {
  const pins = readCache();
  if (pins.length === 0) return "";
  const lines = pins.map((p) => `- ${p.text}`).join("\n");
  return `사용자가 핀해둔 컨텍스트:\n${lines}`;
}
