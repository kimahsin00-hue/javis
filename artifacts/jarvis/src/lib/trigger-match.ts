export interface TriggerEntry {
  trigger: string;
  type: "shortcut" | "macro";
  urls: string[];
  label: string;
}

export interface ShortcutLike {
  trigger: string;
  url: string;
  label: string;
}

export interface MacroLike {
  trigger: string;
  urls: string[];
  name: string;
}

export function buildTriggers(
  shortcuts: ShortcutLike[] | undefined,
  macros: MacroLike[] | undefined,
): TriggerEntry[] {
  const list: TriggerEntry[] = [];
  (shortcuts ?? []).forEach((s) =>
    list.push({ trigger: s.trigger, type: "shortcut", urls: [s.url], label: s.label }),
  );
  (macros ?? []).forEach((m) =>
    list.push({ trigger: m.trigger, type: "macro", urls: m.urls, label: m.name }),
  );
  return list.sort((a, b) => b.trigger.length - a.trigger.length);
}

export function matchTrigger(
  text: string,
  triggers: TriggerEntry[],
): TriggerEntry | null {
  // Strip common Korean filler words used with voice commands
  const cleaned = text
    .trim()
    .toLowerCase()
    .replace(/(실행|열어줘|열어|시작|시작해줘|해줘|해|가자|좀)\.?$/g, "")
    .trim();
  if (!cleaned) return null;

  // 1) exact match
  const exact = triggers.find(
    (tg) => tg.trigger.trim().toLowerCase() === cleaned,
  );
  if (exact) return exact;

  // 2) word-boundary match: trigger appears as separate token, or at start
  const tokens = cleaned.split(/\s+/);
  const tokenMatch = triggers.find((tg) => {
    const trig = tg.trigger.trim().toLowerCase();
    if (!trig || trig.length < 2) return false;
    return tokens.includes(trig) || tokens[0] === trig || tokens[tokens.length - 1] === trig;
  });
  return tokenMatch ?? null;
}
