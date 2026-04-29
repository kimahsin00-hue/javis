import { Router, type IRouter } from "express";
import { eq, desc } from "drizzle-orm";
import { db, conversations, messages } from "../lib/db";
import { CreateConversationBody } from "@workspace/api-zod";
import { openai } from "@workspace/integrations-openai-ai-server";

const router: IRouter = Router();

router.get("/", async (req, res) => {
  const rows = await db
    .select()
    .from(conversations)
    .orderBy(desc(conversations.createdAt));
  res.json(rows);
});

router.post("/", async (req, res) => {
  const parsed = CreateConversationBody.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "잘못된 요청 본문입니다." });
  }
  const [row] = await db
    .insert(conversations)
    .values({ title: parsed.data.title })
    .returning();
  res.status(201).json(row);
});

router.get("/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) {
    return res.status(400).json({ error: "잘못된 ID 입니다." });
  }
  const [conv] = await db
    .select()
    .from(conversations)
    .where(eq(conversations.id, id))
    .limit(1);
  if (!conv) return res.status(404).json({ error: "대화를 찾을 수 없습니다." });

  const msgs = await db
    .select()
    .from(messages)
    .where(eq(messages.conversationId, id))
    .orderBy(messages.createdAt);

  res.json({ ...conv, messages: msgs });
});

router.delete("/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) {
    return res.status(400).json({ error: "잘못된 ID 입니다." });
  }
  const result = await db
    .delete(conversations)
    .where(eq(conversations.id, id))
    .returning({ id: conversations.id });
  if (result.length === 0) {
    return res.status(404).json({ error: "대화를 찾을 수 없습니다." });
  }
  res.status(204).end();
});

router.post("/:id/summarize", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) return res.status(400).json({ error: "잘못된 ID" });

  const msgs = await db
    .select()
    .from(messages)
    .where(eq(messages.conversationId, id))
    .orderBy(messages.createdAt);

  if (msgs.length === 0) return res.json({ summary: "대화 내용이 없습니다." });

  const transcript = msgs
    .map((m) => `${m.role === "user" ? "사용자" : "JARVIS"}: ${m.content}`)
    .join("\n");

  const completion = await openai.chat.completions.create({
    model: "gpt-4o-mini",
    messages: [
      {
        role: "system",
        content:
          "다음 대화를 한국어로 2-3문장으로 간결하게 요약하세요. 핵심 내용과 결론에 집중하세요.",
      },
      { role: "user", content: transcript },
    ],
  });

  res.json({ summary: completion.choices[0]?.message?.content ?? "요약 실패" });
});

router.post("/:id/report", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) return res.status(400).json({ error: "잘못된 ID" });

  const msgs = await db
    .select()
    .from(messages)
    .where(eq(messages.conversationId, id))
    .orderBy(messages.createdAt);

  if (msgs.length === 0) return res.json({ report: "대화 내용이 없습니다." });

  const transcript = msgs
    .map((m) => `**${m.role === "user" ? "분석가" : "JARVIS"}**: ${m.content}`)
    .join("\n\n");

  const completion = await openai.chat.completions.create({
    model: "gpt-4o-mini",
    messages: [
      {
        role: "system",
        content: `당신은 보안 분석 보고서 작성 전문가입니다. 다음 대화 내용을 바탕으로 전문적인 보안 분석 보고서를 한국어 마크다운 형식으로 작성하세요.
보고서 구조:
# 보안 분석 보고서
## 분석 개요
## 주요 발견 사항
## 위협 평가
## 권장 조치
## 결론

내용이 없는 섹션은 생략하세요.`,
      },
      { role: "user", content: transcript },
    ],
  });

  res.json({ report: completion.choices[0]?.message?.content ?? "보고서 생성 실패" });
});

export default router;
