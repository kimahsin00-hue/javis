import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, conversations, messages, userPrefs } from "../lib/db";
import { openai } from "@workspace/integrations-openai-ai-server";
import { SendMessageBody } from "@workspace/api-zod";
import { SYSTEM_PROMPTS, DEFAULT_PREFS, type Persona } from "../lib/personas";

const router: IRouter = Router();

router.post("/:id/messages", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) {
    return res.status(400).json({ error: "잘못된 ID 입니다." });
  }
  const parsed = SendMessageBody.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "메시지 본문이 비어 있습니다." });
  }

  const [conv] = await db
    .select()
    .from(conversations)
    .where(eq(conversations.id, id))
    .limit(1);
  if (!conv) return res.status(404).json({ error: "대화를 찾을 수 없습니다." });

  // Load persona pref
  const [personaRow] = await db
    .select()
    .from(userPrefs)
    .where(eq(userPrefs.key, "persona"))
    .limit(1);
  const persona: Persona =
    (personaRow?.value as Persona) ?? DEFAULT_PREFS.persona;
  const system = SYSTEM_PROMPTS[persona] ?? SYSTEM_PROMPTS.jarvis;

  // Persist user message
  await db.insert(messages).values({
    conversationId: id,
    role: "user",
    content: parsed.data.content,
  });

  // Load full history (after insert) for context
  const history = await db
    .select()
    .from(messages)
    .where(eq(messages.conversationId, id))
    .orderBy(messages.createdAt);

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();

  const send = (obj: unknown) => {
    res.write(`data: ${JSON.stringify(obj)}\n\n`);
  };

  let fullText = "";
  try {
    const stream = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      stream: true,
      messages: [
        { role: "system", content: system },
        ...history.map((m) => ({
          role: m.role as "user" | "assistant" | "system",
          content: m.content,
        })),
      ],
    });

    for await (const chunk of stream) {
      const delta = chunk.choices?.[0]?.delta?.content ?? "";
      if (delta) {
        fullText += delta;
        send({ type: "delta", text: delta });
      }
    }

    const [saved] = await db
      .insert(messages)
      .values({
        conversationId: id,
        role: "assistant",
        content: fullText,
      })
      .returning();

    send({ type: "done", message: saved });
    res.end();
  } catch (err) {
    req.log.error({ err }, "chat stream failed");
    send({ type: "error", error: "응답 생성 중 오류가 발생했습니다." });
    res.end();
  }
});

export default router;
