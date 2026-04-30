// Background poller that periodically fetches news + CVE feeds and matches
// against the user's watchlist keywords. New hits are stored and surfaced via
// browser notifications.

import { useEffect, useRef } from "react";
import {
  listKeywords, addHits, loadSeen, saveSeen, matchAgainst,
  type MatchableItem, type WatchHit,
} from "./watchlist-store";
import { notify, getNotifPermission } from "./notify";
import { isSafeHttpUrl } from "./url-safe";

/** Custom event fired on every successful poll cycle so any open page in the
 * same tab (e.g. /watchlist) can refresh its in-memory state, regardless of
 * whether browser notifications were granted. */
export const WATCHLIST_HIT_EVENT = "zeze1:watchlist-hit";

const POLL_INTERVAL_MS = 5 * 60 * 1000; // 5 min
const FIRST_DELAY_MS = 8 * 1000; // delay first poll so initial render isn't blocked
const MAX_NOTIF_PER_POLL = 3; // avoid spamming user

interface NewsItem {
  id?: string;
  guid?: string;
  link?: string;
  url?: string;
  title?: string;
  description?: string;
  summary?: string;
  source?: string;
}

interface CveItem {
  id?: string;
  cveId?: string;
  url?: string;
  title?: string;
  summary?: string;
  description?: string;
  severity?: string;
}

function apiBase(): string {
  // BASE_URL ends with "/"; api lives under api/
  const b = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
  return `${b}/api`;
}

async function fetchJson<T>(url: string, signal: AbortSignal): Promise<T | null> {
  try {
    const r = await fetch(url, { signal });
    if (!r.ok) return null;
    return (await r.json()) as T;
  } catch {
    return null;
  }
}

function safeFeedUrl(u: string | undefined, fallback: string): string {
  if (u && isSafeHttpUrl(u)) return u;
  return fallback;
}

function normalizeNews(items: NewsItem[]): MatchableItem[] {
  const out: MatchableItem[] = [];
  for (const it of items) {
    const id = String(it.guid ?? it.link ?? it.url ?? it.id ?? it.title ?? "").trim();
    if (!id) continue;
    const rawUrl = it.link ?? it.url;
    out.push({
      id: `news::${id}`,
      title: it.title ?? "(제목 없음)",
      url: safeFeedUrl(rawUrl, ""),
      snippet: it.description ?? it.summary ?? "",
      source: "news",
    });
  }
  return out;
}

function normalizeCves(items: CveItem[]): MatchableItem[] {
  const out: MatchableItem[] = [];
  for (const it of items) {
    const cve = it.cveId ?? it.id ?? "";
    if (!cve) continue;
    const fallback = `https://nvd.nist.gov/vuln/detail/${encodeURIComponent(cve)}`;
    out.push({
      id: `cve::${cve}`,
      title: `[${it.severity ?? "?"}] ${cve} ${it.title ?? ""}`.trim(),
      url: safeFeedUrl(it.url, fallback),
      snippet: it.summary ?? it.description ?? "",
      source: "cve",
    });
  }
  return out;
}

async function pollOnce(signal: AbortSignal): Promise<WatchHit[]> {
  const kws = listKeywords().filter((k) => !k.paused);
  if (kws.length === 0) return [];

  const base = apiBase();
  const wantNews = kws.some((k) => k.source === "news" || k.source === "both");
  const wantCve = kws.some((k) => k.source === "cve" || k.source === "both");

  const [newsResp, cveResp] = await Promise.all([
    wantNews ? fetchJson<{ items: NewsItem[] }>(`${base}/news/items?limit=50`, signal) : Promise.resolve(null),
    wantCve ? fetchJson<{ items: CveItem[] }>(`${base}/news/cve-recent?limit=50`, signal) : Promise.resolve(null),
  ]);

  const items: MatchableItem[] = [
    ...(newsResp?.items ? normalizeNews(newsResp.items) : []),
    ...(cveResp?.items ? normalizeCves(cveResp.items) : []),
  ];
  if (items.length === 0) return [];

  // De-duplicate against previously seen items
  const seen = loadSeen();
  const newItems = items.filter((it) => !seen.has(it.id));
  if (newItems.length === 0) return [];

  const hits = matchAgainst(newItems, kws);

  // Mark every item from this batch as seen, even if no match
  for (const it of items) seen.add(it.id);
  saveSeen(seen);

  if (hits.length === 0) return [];

  const fresh = addHits(hits);
  if (fresh.length === 0) return [];

  // Always notify the in-tab UI so the watchlist page refreshes regardless of
  // OS notification permission state.
  try {
    window.dispatchEvent(new CustomEvent(WATCHLIST_HIT_EVENT, { detail: { fresh } }));
  } catch {
    /* ignore */
  }

  // Surface as OS notifications (capped) only if permission was granted.
  if (getNotifPermission() === "granted") {
    fresh.slice(0, MAX_NOTIF_PER_POLL).forEach((h) => {
      void notify({
        title: `🔔 [${h.source.toUpperCase()}] "${h.keyword}" 매치`,
        body: h.title,
        url: h.url || undefined,
        tag: h.id,
      });
    });
  }
  return fresh;
}

/**
 * Hook to wire up background polling for the duration the component is mounted.
 * Mount once at the app root.
 */
export function useWatchlistPoller(): void {
  const startedRef = useRef(false);
  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    const ctrl = new AbortController();
    let timer: ReturnType<typeof setTimeout> | null = null;

    const tick = async () => {
      try {
        await pollOnce(ctrl.signal);
      } catch {
        /* swallow */
      }
      if (!ctrl.signal.aborted) {
        timer = setTimeout(tick, POLL_INTERVAL_MS);
      }
    };
    timer = setTimeout(tick, FIRST_DELAY_MS);

    return () => {
      ctrl.abort();
      if (timer) clearTimeout(timer);
      startedRef.current = false;
    };
  }, []);
}

/**
 * Manually run a poll cycle (used by the watchlist page's "지금 점검" button).
 * Returns the list of fresh hits.
 */
export async function pollNow(): Promise<WatchHit[]> {
  const ctrl = new AbortController();
  const timeout = setTimeout(() => ctrl.abort(), 30_000);
  try {
    return await pollOnce(ctrl.signal);
  } finally {
    clearTimeout(timeout);
  }
}
