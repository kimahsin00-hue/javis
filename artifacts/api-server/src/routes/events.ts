import { Router, type IRouter } from "express";
import { and, asc, eq, gte, lt } from "drizzle-orm";
import { db } from "../lib/db";
import { eventsTable } from "@workspace/db";
import { CreateEventBody, ParseEventNlBody } from "@workspace/api-zod";
import { parseCalendarNl } from "../lib/openai-helpers";

const router: IRouter = Router();

function serialize(row: typeof eventsTable.$inferSelect) {
  return {
    ...row,
    startAt: row.startAt.toISOString(),
    endAt: row.endAt ? row.endAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

router.get("/", async (req, res) => {
  const fromRaw = typeof req.query.from === "string" ? req.query.from : undefined;
  const toRaw = typeof req.query.to === "string" ? req.query.to : undefined;
  const conds = [] as any[];
  if (fromRaw) {
    const d = new Date(fromRaw);
    if (!isNaN(d.getTime())) conds.push(gte(eventsTable.startAt, d));
  }
  if (toRaw) {
    const d = new Date(toRaw);
    if (!isNaN(d.getTime())) conds.push(lt(eventsTable.startAt, d));
  }
  // Cap to protect client (command palette fetches all) and DB.
  const limitRaw = typeof req.query.limit === "string" ? parseInt(req.query.limit, 10) : NaN;
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(limitRaw, 1), 500) : 200;
  const rows = await db
    .select()
    .from(eventsTable)
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(asc(eventsTable.startAt))
    .limit(limit);
  res.json(rows.map(serialize));
});

router.post("/", async (req, res) => {
  const parsed = CreateEventBody.safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ error: "이벤트 데이터가 올바르지 않습니다." });
  const { title, startAt, endAt, location, notes, source } = parsed.data;
  const start = new Date(startAt);
  if (isNaN(start.getTime()))
    return res.status(400).json({ error: "시작 시각이 올바르지 않습니다." });
  let end: Date | null = null;
  if (endAt) {
    const d = new Date(endAt);
    if (!isNaN(d.getTime())) end = d;
  }
  const [row] = await db
    .insert(eventsTable)
    .values({
      title,
      startAt: start,
      endAt: end,
      location: location ?? null,
      notes: notes ?? null,
      source: source ?? "manual",
    })
    .returning();
  res.status(201).json(serialize(row));
});

router.delete("/:id", async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "잘못된 ID" });
  const result = await db.delete(eventsTable).where(eq(eventsTable.id, id)).returning();
  if (result.length === 0) return res.status(404).json({ error: "이벤트를 찾을 수 없습니다." });
  res.status(204).end();
});

router.post("/parse-nl", async (req, res) => {
  const parsed = ParseEventNlBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "텍스트가 필요합니다." });
  // Independent length cap (the OpenAPI schema may not enforce maxLength).
  const text = parsed.data.text.trim();
  if (!text) return res.status(400).json({ error: "텍스트가 비어 있습니다." });
  if (text.length > 500) {
    return res.status(413).json({ error: "텍스트가 너무 깁니다. 500자 이하로 입력해 주세요." });
  }
  try {
    const result = await parseCalendarNl(text, parsed.data.nowIso ?? undefined);
    res.json(result);
  } catch (err) {
    req.log.error({ err }, "calendar parse-nl failed");
    res.status(500).json({ error: "자연어 파싱에 실패했습니다." });
  }
});

export default router;
