import { Router, type IRouter } from "express";
import { LookupDnsBody } from "@workspace/api-zod";

const router: IRouter = Router();

const DNS_TYPE_MAP: Record<string, number> = {
  A: 1, AAAA: 28, MX: 15, NS: 2, TXT: 16, CNAME: 5, SOA: 6, PTR: 12,
};

router.post("/dns", async (req, res) => {
  const parsed = LookupDnsBody.safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ error: "도메인이 필요합니다." });

  const { domain, type = "A" } = parsed.data;
  try {
    const typeNum = DNS_TYPE_MAP[type] ?? 1;
    const url = `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=${typeNum}`;
    const response = await fetch(url, {
      headers: { Accept: "application/dns-json" },
    });
    const data = (await response.json()) as any;

    const records = (data.Answer ?? []).map((r: any) => ({
      name: r.name,
      type: Object.entries(DNS_TYPE_MAP).find(([, v]) => v === r.type)?.[0] ?? String(r.type),
      TTL: r.TTL,
      data: r.data,
    }));

    res.json({ domain, type, records });
  } catch (err) {
    req.log.error({ err }, "dns lookup failed");
    res.status(500).json({ error: "DNS 조회에 실패했습니다." });
  }
});

export default router;
