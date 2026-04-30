import { Router, type IRouter } from "express";
import { desc, eq, sql } from "drizzle-orm";
import { db } from "../lib/db";
import { contextPins, paletteHistory, watchlistKeywords } from "@workspace/db";
import {
  CreateContextPinBody,
  PushPaletteHistoryBody,
  AddWatchlistKeywordBody,
} from "@workspace/api-zod";

const router: IRouter = Router();

const MAX_PINS = 20;
const MAX_HISTORY = 8;
const MAX_WATCH = 50;

// --- Context pins ---

router.get("/context-pins", async (_req, res) => {
  const rows = await db
    .select()
    .from(contextPins)
    .orderBy(desc(contextPins.createdAt))
    .limit(MAX_PINS);
  res.json(
    rows.map((r) => ({
      id: r.id,
      text: r.text.slice(0, 256),
      createdAt: r.createdAt.toISOString(),
    })),
  );
});

router.post("/context-pins", async (req, res) => {
  const parsed = CreateContextPinBody.safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ error: "핀 텍스트가 올바르지 않습니다." });
  const text = parsed.data.text.trim().slice(0, 256);
  if (!text) return res.status(400).json({ error: "빈 핀입니다." });
  const [row] = await db.insert(contextPins).values({ text }).returning();
  // trim oldest beyond MAX_PINS
  const all = await db
    .select({ id: contextPins.id })
    .from(contextPins)
    .orderBy(desc(contextPins.createdAt));
  if (all.length > MAX_PINS) {
    const toDelete = all.slice(MAX_PINS).map((r) => r.id);
    await Promise.all(
      toDelete.map((id) => db.delete(contextPins).where(eq(contextPins.id, id))),
    );
  }
  res.status(201).json({
    id: row.id,
    text: row.text,
    createdAt: row.createdAt.toISOString(),
  });
});

router.delete("/context-pins/:id", async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isFinite(id)) return res.status(400).json({ error: "ID 오류" });
  await db.delete(contextPins).where(eq(contextPins.id, id));
  res.status(204).end();
});

// --- Palette history ---

router.get("/palette-history", async (_req, res) => {
  const rows = await db
    .select()
    .from(paletteHistory)
    .orderBy(desc(paletteHistory.lastUsedAt))
    .limit(MAX_HISTORY);
  res.json(
    rows.map((r) => ({
      id: r.id,
      command: r.command,
      count: r.count,
      lastUsedAt: r.lastUsedAt.toISOString(),
    })),
  );
});

router.post("/palette-history", async (req, res) => {
  const parsed = PushPaletteHistoryBody.safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ error: "명령이 올바르지 않습니다." });
  const command = parsed.data.command.trim().slice(0, 200);
  if (!command) return res.status(400).json({ error: "빈 명령입니다." });

  const existing = await db
    .select()
    .from(paletteHistory)
    .where(eq(paletteHistory.command, command))
    .limit(1);
  if (existing.length > 0) {
    await db
      .update(paletteHistory)
      .set({ count: existing[0].count + 1, lastUsedAt: new Date() })
      .where(eq(paletteHistory.id, existing[0].id));
  } else {
    await db.insert(paletteHistory).values({ command });
  }

  // trim
  const all = await db
    .select({ id: paletteHistory.id })
    .from(paletteHistory)
    .orderBy(desc(paletteHistory.lastUsedAt));
  if (all.length > MAX_HISTORY) {
    const toDelete = all.slice(MAX_HISTORY).map((r) => r.id);
    await Promise.all(
      toDelete.map((id) =>
        db.delete(paletteHistory).where(eq(paletteHistory.id, id)),
      ),
    );
  }

  const rows = await db
    .select()
    .from(paletteHistory)
    .orderBy(desc(paletteHistory.lastUsedAt))
    .limit(MAX_HISTORY);
  res.json(
    rows.map((r) => ({
      id: r.id,
      command: r.command,
      count: r.count,
      lastUsedAt: r.lastUsedAt.toISOString(),
    })),
  );
});

router.delete("/palette-history", async (_req, res) => {
  await db.execute(sql`TRUNCATE TABLE palette_history RESTART IDENTITY`);
  res.status(204).end();
});

// --- Watchlist keywords ---

router.get("/watchlist", async (_req, res) => {
  const rows = await db
    .select()
    .from(watchlistKeywords)
    .orderBy(desc(watchlistKeywords.createdAt))
    .limit(MAX_WATCH);
  res.json(
    rows.map((r) => ({
      id: r.id,
      keyword: r.keyword,
      createdAt: r.createdAt.toISOString(),
    })),
  );
});

router.post("/watchlist", async (req, res) => {
  const parsed = AddWatchlistKeywordBody.safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ error: "키워드가 올바르지 않습니다." });
  const keyword = parsed.data.keyword.trim().slice(0, 64);
  if (!keyword) return res.status(400).json({ error: "빈 키워드입니다." });

  const existing = await db
    .select()
    .from(watchlistKeywords)
    .where(eq(watchlistKeywords.keyword, keyword))
    .limit(1);
  if (existing.length > 0) {
    return res.status(201).json({
      id: existing[0].id,
      keyword: existing[0].keyword,
      createdAt: existing[0].createdAt.toISOString(),
    });
  }
  const [row] = await db
    .insert(watchlistKeywords)
    .values({ keyword })
    .returning();

  // trim
  const all = await db
    .select({ id: watchlistKeywords.id })
    .from(watchlistKeywords)
    .orderBy(desc(watchlistKeywords.createdAt));
  if (all.length > MAX_WATCH) {
    const toDelete = all.slice(MAX_WATCH).map((r) => r.id);
    await Promise.all(
      toDelete.map((id) =>
        db.delete(watchlistKeywords).where(eq(watchlistKeywords.id, id)),
      ),
    );
  }

  res.status(201).json({
    id: row.id,
    keyword: row.keyword,
    createdAt: row.createdAt.toISOString(),
  });
});

router.delete("/watchlist/:id", async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isFinite(id)) return res.status(400).json({ error: "ID 오류" });
  await db.delete(watchlistKeywords).where(eq(watchlistKeywords.id, id));
  res.status(204).end();
});

export default router;
