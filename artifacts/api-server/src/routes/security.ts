import { Router, type IRouter } from "express";
import {
  ScanUrlBody,
  CheckPasswordBody,
  GeneratePasswordBody,
  AnalyzePhishingBody,
  ComputeHashBody,
  EncodeTextBody,
  SearchCveQueryParams,
  CheckBreachQueryParams,
} from "@workspace/api-zod";
import {
  scanUrl,
  checkPassword,
  generatePassword,
  computeHashes,
  encodeText,
  type EncodeOp,
} from "../lib/security";
import { searchCve } from "../lib/cve";
import { checkBreachedPassword } from "../lib/breach";
import { analyzePhishing } from "../lib/openai-helpers";

const router: IRouter = Router();

router.post("/url-scan", (req, res) => {
  const parsed = ScanUrlBody.safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ error: "URL이 필요합니다." });
  res.json(scanUrl(parsed.data.url));
});

router.post("/password-check", (req, res) => {
  const parsed = CheckPasswordBody.safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ error: "비밀번호가 필요합니다." });
  res.json(checkPassword(parsed.data.password));
});

router.post("/password-generate", (req, res) => {
  const parsed = GeneratePasswordBody.safeParse(req.body ?? {});
  if (!parsed.success)
    return res.status(400).json({ error: "잘못된 옵션입니다." });
  res.json(generatePassword(parsed.data));
});

router.post("/phishing-analyze", async (req, res) => {
  const parsed = AnalyzePhishingBody.safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ error: "분석할 텍스트가 필요합니다." });
  try {
    res.json(await analyzePhishing(parsed.data.text));
  } catch (err) {
    req.log.error({ err }, "phishing analysis failed");
    res.status(500).json({ error: "피싱 분석에 실패했습니다." });
  }
});

router.post("/hash", (req, res) => {
  const parsed = ComputeHashBody.safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ error: "텍스트가 필요합니다." });
  const algos = (parsed.data.algorithms ?? [
    "md5",
    "sha1",
    "sha256",
    "sha512",
  ]) as ("md5" | "sha1" | "sha256" | "sha512")[];
  res.json({ results: computeHashes(parsed.data.text, algos) });
});

router.post("/encode", (req, res) => {
  const parsed = EncodeTextBody.safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ error: "텍스트와 작업이 필요합니다." });
  try {
    const result = encodeText(
      parsed.data.text,
      parsed.data.operation as EncodeOp,
    );
    res.json({ result });
  } catch (err) {
    res.status(400).json({ error: "변환에 실패했습니다." });
  }
});

router.get("/cve-search", async (req, res) => {
  const parsed = SearchCveQueryParams.safeParse(req.query);
  if (!parsed.success)
    return res.status(400).json({ error: "검색어(q)가 필요합니다." });
  try {
    const results = await searchCve(parsed.data.q, 10);
    res.json(results);
  } catch (err) {
    req.log.warn({ err }, "cve search failed");
    res.status(502).json({ error: "CVE 검색 서비스에 접근할 수 없습니다." });
  }
});

router.get("/breach-check", async (req, res) => {
  const parsed = CheckBreachQueryParams.safeParse(req.query);
  if (!parsed.success)
    return res.status(400).json({ error: "비밀번호가 필요합니다." });
  try {
    const result = await checkBreachedPassword(parsed.data.password);
    res.json(result);
  } catch (err) {
    req.log.warn({ err }, "breach check failed");
    res.status(502).json({ error: "유출 데이터베이스에 접근할 수 없습니다." });
  }
});

export default router;
