import { Router, type IRouter } from "express";
import { LookupIpBody } from "@workspace/api-zod";

const router: IRouter = Router();

router.post("/ip-lookup", async (req, res) => {
  const parsed = LookupIpBody.safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ error: "대상 IP/도메인이 필요합니다." });

  const { target } = parsed.data;
  try {
    const response = await fetch(
      `http://ip-api.com/json/${encodeURIComponent(target)}?fields=status,message,country,countryCode,region,regionName,city,zip,lat,lon,isp,org,as,query`,
    );
    const data = await response.json();
    res.json(data);
  } catch (err) {
    req.log.error({ err }, "ip-lookup failed");
    res.status(500).json({ error: "IP 조회에 실패했습니다." });
  }
});

export default router;
