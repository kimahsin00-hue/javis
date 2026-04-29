import { Router, type IRouter } from "express";
import { eq, inArray } from "drizzle-orm";
import { db, userPrefs } from "../lib/db";
import { UpdatePrefsBody } from "@workspace/api-zod";
import { DEFAULT_PREFS } from "../lib/personas";

const router: IRouter = Router();

const PREF_KEYS = [
  "wakeWord",
  "persona",
  "voice",
  "ttsEnabled",
  "wakeListenEnabled",
  "theme",
  "language",
  "micDeviceId",
  "speakerDeviceId",
  "micGain",
] as const;

async function loadPrefs() {
  const rows = await db
    .select()
    .from(userPrefs)
    .where(inArray(userPrefs.key, [...PREF_KEYS]));
  const map: Record<string, unknown> = {};
  for (const r of rows) map[r.key] = r.value;
  return {
    wakeWord: (map.wakeWord as string) ?? DEFAULT_PREFS.wakeWord,
    persona: (map.persona as string) ?? DEFAULT_PREFS.persona,
    voice: (map.voice as string) ?? DEFAULT_PREFS.voice,
    ttsEnabled:
      typeof map.ttsEnabled === "boolean"
        ? map.ttsEnabled
        : DEFAULT_PREFS.ttsEnabled,
    wakeListenEnabled:
      typeof map.wakeListenEnabled === "boolean"
        ? map.wakeListenEnabled
        : DEFAULT_PREFS.wakeListenEnabled,
    theme: (map.theme as string) ?? DEFAULT_PREFS.theme,
    language: (map.language as string) ?? DEFAULT_PREFS.language,
    micDeviceId: (map.micDeviceId as string | null) ?? null,
    speakerDeviceId: (map.speakerDeviceId as string | null) ?? null,
    micGain: typeof map.micGain === "number" ? map.micGain : 1,
  };
}

router.get("/", async (_req, res) => {
  res.json(await loadPrefs());
});

router.put("/", async (req, res) => {
  const parsed = UpdatePrefsBody.safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ error: "잘못된 환경설정입니다." });

  for (const [key, value] of Object.entries(parsed.data)) {
    if (value === undefined) continue;
    if (!(PREF_KEYS as readonly string[]).includes(key)) continue;
    const existing = await db
      .select()
      .from(userPrefs)
      .where(eq(userPrefs.key, key))
      .limit(1);
    if (existing.length > 0) {
      await db
        .update(userPrefs)
        .set({ value: value as never, updatedAt: new Date() })
        .where(eq(userPrefs.key, key));
    } else {
      await db.insert(userPrefs).values({ key, value: value as never });
    }
  }

  res.json(await loadPrefs());
});

export default router;
