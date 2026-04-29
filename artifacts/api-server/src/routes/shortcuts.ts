import { Router, type IRouter } from "express";
import { eq, desc } from "drizzle-orm";
import { db, shortcutsTable } from "../lib/db";
import { CreateShortcutBody } from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/", async (_req, res) => {
  const rows = await db
    .select()
    .from(shortcutsTable)
    .orderBy(desc(shortcutsTable.createdAt));
  res.json(rows);
});

router.post("/", async (req, res) => {
  const parsed = CreateShortcutBody.safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ error: "잘못된 요청입니다." });
  const [row] = await db
    .insert(shortcutsTable)
    .values(parsed.data)
    .returning();
  res.status(201).json(row);
});

router.delete("/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id))
    return res.status(400).json({ error: "잘못된 ID 입니다." });
  const result = await db
    .delete(shortcutsTable)
    .where(eq(shortcutsTable.id, id))
    .returning({ id: shortcutsTable.id });
  if (result.length === 0)
    return res.status(404).json({ error: "단축어를 찾을 수 없습니다." });
  res.status(204).end();
});

export default router;
