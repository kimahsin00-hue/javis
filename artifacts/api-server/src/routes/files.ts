import { Router, type IRouter, type Request, type Response, type NextFunction } from "express";
import multer from "multer";
import {
  analyzeImage,
  analyzeText,
  extractPdfText,
} from "../lib/file-analyzer";

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BYTES, files: 1 },
});

const ALLOWED_IMAGE = new Set(["image/png", "image/jpeg", "image/jpg", "image/webp", "image/gif"]);
const ALLOWED_TEXT_EXT = new Set([
  "txt", "log", "md", "json", "yaml", "yml", "csv", "tsv",
  "conf", "ini", "env", "xml", "html", "htm", "py", "js", "ts",
  "tsx", "jsx", "sh", "ps1", "bat", "go", "rs", "java", "kt",
  "rb", "php", "c", "cpp", "h", "sql", "pcap", "har",
]);

// Simple in-memory rate limit per client IP: 10 analyses / 5 min, max 1 in flight per IP
const RATE_WINDOW_MS = 5 * 60 * 1000;
const RATE_MAX = 10;
const buckets = new Map<string, number[]>();
const inflight = new Set<string>();

function clientKey(req: Request): string {
  const fwd = req.header("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.ip || req.socket?.remoteAddress || "unknown";
}

function rateLimit(req: Request, res: Response, next: NextFunction) {
  const key = clientKey(req);
  const now = Date.now();
  const arr = buckets.get(key) ?? [];
  const recent = arr.filter((t) => now - t < RATE_WINDOW_MS);
  if (recent.length >= RATE_MAX) {
    return res.status(429).json({ error: "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요." });
  }
  if (inflight.has(key)) {
    return res.status(429).json({ error: "이전 분석이 진행 중입니다. 완료 후 다시 시도해 주세요." });
  }
  recent.push(now);
  buckets.set(key, recent);
  inflight.add(key);
  res.on("finish", () => inflight.delete(key));
  res.on("close", () => inflight.delete(key));
  next();
}

const router: IRouter = Router();

router.post("/analyze", rateLimit, upload.single("file"), async (req, res) => {
  const file = req.file;
  if (!file) return res.status(400).json({ error: "파일이 첨부되지 않았습니다." });
  if (file.size === 0) return res.status(400).json({ error: "빈 파일입니다." });

  const question = typeof req.body?.question === "string" && req.body.question.trim()
    ? String(req.body.question).slice(0, 1000)
    : undefined;

  const filename = file.originalname || "unnamed";
  const ext = (filename.split(".").pop() ?? "").toLowerCase();
  const mimetype = (file.mimetype ?? "").toLowerCase();

  try {
    if (ALLOWED_IMAGE.has(mimetype)) {
      const result = await analyzeImage({
        filename,
        bytes: file.size,
        buffer: file.buffer,
        mimetype,
        question,
      });
      return res.json(result);
    }

    if (mimetype === "application/pdf" || ext === "pdf") {
      const text = await extractPdfText(file.buffer);
      if (!text.trim()) {
        return res.status(422).json({ error: "PDF에서 텍스트를 추출하지 못했습니다. 스캔본일 수 있습니다." });
      }
      const result = await analyzeText({
        filename,
        bytes: file.size,
        text,
        question,
        kind: "pdf",
      });
      return res.json(result);
    }

    if (mimetype.startsWith("text/") || ALLOWED_TEXT_EXT.has(ext)) {
      const text = file.buffer.toString("utf-8");
      const result = await analyzeText({
        filename,
        bytes: file.size,
        text,
        question,
        kind: "text",
      });
      return res.json(result);
    }

    return res.status(415).json({
      error: `지원하지 않는 파일 형식입니다 (${mimetype || ext || "unknown"}). 이미지, PDF, 텍스트/로그 파일만 가능합니다.`,
    });
  } catch (err: any) {
    req.log.warn({ err: err?.message ?? String(err), filename }, "file analyze failed");
    return res.status(500).json({ error: "파일 분석 중 오류가 발생했습니다.", detail: err?.message ?? null });
  }
});

// Multer error handler must be registered after routes that use multer
router.use((err: any, _req: any, res: any, next: any) => {
  if (err?.code === "LIMIT_FILE_SIZE") {
    return res.status(413).json({ error: "파일이 너무 큽니다 (최대 10MB)." });
  }
  if (err) return res.status(400).json({ error: err?.message ?? "업로드 오류" });
  next();
});

export default router;
