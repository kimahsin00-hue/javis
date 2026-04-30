// Keyword watchlist (localStorage). Polled against /api/news/items and
// /api/news/cve-recent. Matches surface as Notification API toasts.

export type WatchSource = "news" | "cve" | "both";

export interface WatchKeyword {
  id: string;
  keyword: string;
  source: WatchSource;
  caseSensitive: boolean;
  paused: boolean;
  createdAt: number;
}

export interface WatchHit {
  id: string;            // hit id (keyword + sourceItemId)
  keywordId: string;
  keyword: string;
  source: "news" | "cve";
  itemId: string;
  title: string;
  url: string;
  snippet?: string;
  matchedAt: number;
}

const KW_KEY = "zeze1.watchlist.keywords.v1";
const HITS_KEY = "zeze1.watchlist.hits.v1";
const SEEN_KEY = "zeze1.watchlist.seen.v1";
const MAX_HITS = 200;
const MAX_SEEN = 1000;

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function write<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* quota / private mode */
  }
}

// ── keywords ──────────────────────────────────────────────────────
export function listKeywords(): WatchKeyword[] {
  return read<WatchKeyword[]>(KW_KEY, []);
}

export function addKeyword(input: { keyword: string; source: WatchSource; caseSensitive?: boolean }): WatchKeyword | null {
  const keyword = input.keyword.trim();
  if (!keyword) return null;
  const list = listKeywords();
  if (list.some((k) => k.keyword === keyword && k.source === input.source && k.caseSensitive === !!input.caseSensitive)) {
    return null;
  }
  const kw: WatchKeyword = {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    keyword,
    source: input.source,
    caseSensitive: !!input.caseSensitive,
    paused: false,
    createdAt: Date.now(),
  };
  write(KW_KEY, [kw, ...list]);
  return kw;
}

export function removeKeyword(id: string): void {
  write(KW_KEY, listKeywords().filter((k) => k.id !== id));
  // Also drop hits for this keyword
  write(HITS_KEY, listHits().filter((h) => h.keywordId !== id));
}

export function togglePaused(id: string): void {
  write(
    KW_KEY,
    listKeywords().map((k) => (k.id === id ? { ...k, paused: !k.paused } : k)),
  );
}

// ── hits ──────────────────────────────────────────────────────────
export function listHits(): WatchHit[] {
  return read<WatchHit[]>(HITS_KEY, []);
}

export function addHits(hits: WatchHit[]): WatchHit[] {
  if (hits.length === 0) return [];
  const existing = listHits();
  const existingIds = new Set(existing.map((h) => h.id));
  const fresh = hits.filter((h) => !existingIds.has(h.id));
  if (fresh.length === 0) return [];
  const next = [...fresh, ...existing].slice(0, MAX_HITS);
  write(HITS_KEY, next);
  return fresh;
}

export function clearHits(): void {
  write(HITS_KEY, []);
}

// ── seen item ids (avoid re-notifying) ────────────────────────────
export function loadSeen(): Set<string> {
  return new Set(read<string[]>(SEEN_KEY, []));
}

export function saveSeen(seen: Set<string>): void {
  // Keep size bounded — keep newest entries (insertion order in JS Set).
  const arr = Array.from(seen);
  const trimmed = arr.length > MAX_SEEN ? arr.slice(arr.length - MAX_SEEN) : arr;
  write(SEEN_KEY, trimmed);
}

// ── matching ──────────────────────────────────────────────────────
export interface MatchableItem {
  id: string;
  title: string;
  url: string;
  snippet?: string;
  source: "news" | "cve";
}

export function matchAgainst(items: MatchableItem[], kws: WatchKeyword[]): WatchHit[] {
  const out: WatchHit[] = [];
  for (const item of items) {
    const haystack = `${item.title}\n${item.snippet ?? ""}`;
    const haystackLower = haystack.toLowerCase();
    for (const kw of kws) {
      if (kw.paused) continue;
      if (kw.source !== "both" && kw.source !== item.source) continue;
      const found = kw.caseSensitive
        ? haystack.includes(kw.keyword)
        : haystackLower.includes(kw.keyword.toLowerCase());
      if (!found) continue;
      out.push({
        id: `${kw.id}::${item.source}::${item.id}`,
        keywordId: kw.id,
        keyword: kw.keyword,
        source: item.source,
        itemId: item.id,
        title: item.title,
        url: item.url,
        snippet: item.snippet,
        matchedAt: Date.now(),
      });
    }
  }
  return out;
}
