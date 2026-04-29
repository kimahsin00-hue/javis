import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db } from "../lib/db";
import { iocsTable } from "@workspace/db";
import { CreateIocBody } from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/", async (_req, res) => {
  const rows = await db.select().from(iocsTable).orderBy(iocsTable.createdAt);
  res.json(rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })));
});

router.post("/", async (req, res) => {
  const parsed = CreateIocBody.safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ error: "IOC 데이터가 올바르지 않습니다." });

  const { type, value, tags = [], notes } = parsed.data;
  const [row] = await db
    .insert(iocsTable)
    .values({ type, value, tags, notes: notes ?? null })
    .returning();
  res.status(201).json({ ...row, createdAt: row.createdAt.toISOString() });
});

router.delete("/:id", async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "잘못된 ID" });
  await db.delete(iocsTable).where(eq(iocsTable.id, id));
  res.status(204).end();
});

export default router;
