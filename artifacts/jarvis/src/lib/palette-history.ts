// Palette command history — server-backed for multi-device sync.
// localStorage holds an offline cache so initial render isn't blank.

const LEGACY_KEY = "zeze1.palette-history.v1";
const CACHE_KEY = "zeze1.palette-history.cache.v2";
const MIGRATED_KEY = "zeze1.palette-history.migrated.v1";
const MAX = 8;

interface ServerEntry {
  id: number;
  command: string;
  count: number;
  lastUsedAt: string;
}

function readCache(): string[] {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed))
        return parsed.filter((s) => typeof s === "string").slice(0, MAX);
    }
  } catch {
    /* ignore */
  }
  try {
    const raw = localStorage.getItem(LEGACY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((s) => typeof s === "string").slice(0, MAX)
      : [];
  } catch {
    return [];
  }
}

function writeCache(items: string[]): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(items.slice(0, MAX)));
  } catch {
    /* quota */
  }
}

async function migrateLegacyOnce(): Promise<void> {
  try {
    if (localStorage.getItem(MIGRATED_KEY) === "1") return;
    const raw = localStorage.getItem(LEGACY_KEY);
    if (!raw) {
      localStorage.setItem(MIGRATED_KEY, "1");
      return;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      localStorage.setItem(MIGRATED_KEY, "1");
      return;
    }
    // Push oldest-first so server timestamps reflect intended order. Only mark
    // migrated when every POST succeeds, so offline first runs retry next time.
    let allOk = true;
    for (const cmd of parsed
      .filter((s) => typeof s === "string")
      .slice(0, MAX)
      .reverse()) {
      try {
        const res = await fetch("/api/sync/palette-history", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ command: cmd }),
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
    /* ignore */
  }
}

export async function loadHistory(): Promise<string[]> {
  await migrateLegacyOnce();
  try {
    const res = await fetch("/api/sync/palette-history");
    if (!res.ok) throw new Error("fetch failed");
    const list = (await res.json()) as ServerEntry[];
    const items = list.map((e) => e.command).slice(0, MAX);
    writeCache(items);
    return items;
  } catch {
    return readCache();
  }
}

export function loadHistoryCached(): string[] {
  return readCache();
}

export async function pushHistory(query: string): Promise<string[]> {
  const q = query.trim();
  if (!q) return loadHistory();
  try {
    const res = await fetch("/api/sync/palette-history", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ command: q.slice(0, 200) }),
    });
    if (res.ok) {
      const list = (await res.json()) as ServerEntry[];
      const items = list.map((e) => e.command).slice(0, MAX);
      writeCache(items);
      return items;
    }
  } catch {
    /* fall through to local-only update */
  }
  // Offline / failed: best-effort local update so UI feels responsive.
  const prev = readCache().filter((s) => s !== q);
  const next = [q, ...prev].slice(0, MAX);
  writeCache(next);
  return next;
}

export async function clearHistory(): Promise<void> {
  try {
    await fetch("/api/sync/palette-history", { method: "DELETE" });
  } catch {
    /* ignore */
  }
  writeCache([]);
}
