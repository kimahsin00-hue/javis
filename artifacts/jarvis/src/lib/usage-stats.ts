const STATS_KEY = "zeze1_usage_stats_v1";

type DailyStats = {
  date: string;
  toolUses: number;
  toolBreakdown: Record<string, number>;
};

type StatsStore = {
  days: Record<string, DailyStats>;
};

function todayKey(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function load(): StatsStore {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (!raw) return { days: {} };
    return JSON.parse(raw) as StatsStore;
  } catch {
    return { days: {} };
  }
}

function save(store: StatsStore) {
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(store));
    window.dispatchEvent(new Event("usage-stats-updated"));
  } catch {
    /* ignore quota errors */
  }
}

export function recordToolUse(toolName: string) {
  const store = load();
  const key = todayKey();
  const day = store.days[key] ?? { date: key, toolUses: 0, toolBreakdown: {} };
  day.toolUses += 1;
  day.toolBreakdown[toolName] = (day.toolBreakdown[toolName] ?? 0) + 1;
  store.days[key] = day;
  save(store);
}

export function getTodayStats(): DailyStats {
  const store = load();
  const key = todayKey();
  return store.days[key] ?? { date: key, toolUses: 0, toolBreakdown: {} };
}

export function getTopToolToday(): { name: string; count: number } | null {
  const today = getTodayStats();
  const entries = Object.entries(today.toolBreakdown);
  if (entries.length === 0) return null;
  entries.sort((a, b) => b[1] - a[1]);
  return { name: entries[0][0], count: entries[0][1] };
}

export const USAGE_STATS_EVENT = "usage-stats-updated";
