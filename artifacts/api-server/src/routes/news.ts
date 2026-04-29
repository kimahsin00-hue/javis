import { Router, type IRouter } from "express";
import { FEEDS, fetchFeed, findFeed } from "../lib/news";
import { fetchRecentCves } from "../lib/cve-recent";

const router: IRouter = Router();

router.get("/feeds", (_req, res) => {
  res.json(
    FEEDS.map((f) => ({
      id: f.id,
      name: f.name,
      category: f.category,
      lang: f.lang,
      desc: f.desc,
    })),
  );
});

router.get("/items", async (req, res) => {
  const sourceId = String(req.query.source ?? "");
  if (!sourceId) return res.status(400).json({ error: "source 파라미터가 필요합니다." });
  const feed = findFeed(sourceId);
  if (!feed) return res.status(404).json({ error: "알 수 없는 소스입니다." });
  try {
    const items = await fetchFeed(feed);
    res.json(items);
  } catch (err) {
    req.log.warn({ err, sourceId }, "feed fetch failed");
    res.status(502).json({ error: "피드를 불러올 수 없습니다." });
  }
});

const ALLOWED_SEVERITIES = new Set(["all", "critical", "high", "medium", "low"]);

router.get("/cve-recent", async (req, res) => {
  const sevRaw = req.query.severity ? String(req.query.severity).toLowerCase() : "all";
  const severity = ALLOWED_SEVERITIES.has(sevRaw) ? sevRaw : "all";
  let limit = 20;
  if (req.query.limit !== undefined) {
    const n = Number(req.query.limit);
    if (Number.isFinite(n) && n > 0) limit = Math.min(Math.max(Math.floor(n), 1), 50);
  }
  try {
    const items = await fetchRecentCves({ severity, limit });
    res.json(items);
  } catch (err) {
    req.log.warn({ err }, "recent cve fetch failed");
    res.status(502).json({ error: "CVE 데이터를 불러올 수 없습니다." });
  }
});

export default router;
