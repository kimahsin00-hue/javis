import { Router, type IRouter } from "express";

const router: IRouter = Router();

/**
 * Passive subdomain enumeration via crt.sh certificate transparency logs.
 * No active scanning — purely public CT log lookup.
 */
router.get("/subdomains", async (req, res) => {
  const domain = String(req.query["domain"] ?? "").trim().toLowerCase();
  if (!domain || !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(domain)) {
    return res
      .status(400)
      .json({ error: "유효한 도메인을 입력하세요. 예: example.com" });
  }
  try {
    const url = `https://crt.sh/?q=%25.${encodeURIComponent(domain)}&output=json`;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 25_000);
    const r = await fetch(url, {
      signal: ctrl.signal,
      headers: { "User-Agent": "ZEZE1-OS/1.0" },
    });
    clearTimeout(timer);
    if (!r.ok) {
      return res
        .status(502)
        .json({ error: `crt.sh 응답 오류 (${r.status})` });
    }
    const data = (await r.json()) as Array<{ name_value?: string }>;
    const set = new Set<string>();
    for (const row of data) {
      const names = (row.name_value ?? "").split(/\n/);
      for (const n of names) {
        const name = n.trim().toLowerCase();
        if (name && (name === domain || name.endsWith(`.${domain}`))) {
          // strip leading wildcard
          set.add(name.replace(/^\*\./, ""));
        }
      }
    }
    const subdomains = Array.from(set).sort();
    res.json({
      domain,
      count: subdomains.length,
      subdomains,
      source: "crt.sh (Certificate Transparency)",
    });
  } catch (err) {
    req.log.error({ err }, "crt.sh lookup failed");
    res.status(502).json({ error: "조회 실패. 잠시 후 다시 시도하세요." });
  }
});

export default router;
