import { Router, type IRouter } from "express";
import { QuickResolveBody } from "@workspace/api-zod";
import { quickResolve } from "../lib/openai-helpers";

const router: IRouter = Router();

router.post("/", async (req, res) => {
  const parsed = QuickResolveBody.safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ error: "텍스트가 필요합니다." });
  try {
    const result = await quickResolve(parsed.data.text);
    res.json(result);
  } catch (err) {
    req.log.error({ err }, "quick-resolve failed");
    res.status(500).json({ error: "명령 해석에 실패했습니다." });
  }
});

export default router;
