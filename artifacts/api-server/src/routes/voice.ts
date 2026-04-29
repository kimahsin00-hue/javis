import { Router, type IRouter } from "express";
import { textToSpeech } from "@workspace/integrations-openai-ai-server/audio";
import { TextToSpeechBody } from "@workspace/api-zod";

const router: IRouter = Router();

router.post("/tts", async (req, res) => {
  const parsed = TextToSpeechBody.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "텍스트가 필요합니다." });
  }
  const voice = (parsed.data.voice ?? "nova") as
    | "alloy"
    | "echo"
    | "fable"
    | "onyx"
    | "nova"
    | "shimmer";
  try {
    const buf = await textToSpeech(parsed.data.text, voice, "mp3");
    res.setHeader("Content-Type", "audio/mpeg");
    res.setHeader("Cache-Control", "no-store");
    res.send(buf);
  } catch (err) {
    req.log.error({ err }, "TTS failed");
    res.status(500).json({ error: "음성 합성에 실패했습니다." });
  }
});

export default router;
