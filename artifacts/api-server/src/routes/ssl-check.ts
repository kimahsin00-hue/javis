import { Router, type IRouter } from "express";
import tls from "tls";
import { CheckSslBody } from "@workspace/api-zod";

const router: IRouter = Router();

function parseCertField(field: Record<string, string[]> | undefined): string {
  if (!field) return "Unknown";
  return Object.entries(field)
    .map(([k, v]) => `${k}=${Array.isArray(v) ? v.join(", ") : v}`)
    .join(", ");
}

router.post("/ssl-check", async (req, res) => {
  const parsed = CheckSslBody.safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ error: "호스트명이 필요합니다." });

  const { hostname } = parsed.data;
  const cleanHost = hostname.replace(/^https?:\/\//, "").split("/")[0].split(":")[0];

  try {
    const cert = await new Promise<tls.PeerCertificate>((resolve, reject) => {
      const socket = tls.connect(
        { host: cleanHost, port: 443, servername: cleanHost, rejectUnauthorized: false },
        () => {
          const c = socket.getPeerCertificate(false);
          socket.end();
          resolve(c);
        },
      );
      socket.on("error", reject);
      socket.setTimeout(8000, () => {
        socket.destroy();
        reject(new Error("Connection timed out"));
      });
    });

    const validFrom = cert.valid_from ? new Date(cert.valid_from).toISOString() : "";
    const validTo = cert.valid_to ? new Date(cert.valid_to).toISOString() : "";
    const now = Date.now();
    const expiry = validTo ? new Date(validTo).getTime() : 0;
    const daysLeft = expiry ? Math.floor((expiry - now) / 86400000) : 0;
    const valid = daysLeft > 0;

    const sans: string[] = [];
    if ((cert as any).subjectaltname) {
      const raw: string = (cert as any).subjectaltname;
      raw.split(",").forEach((s) => {
        const trimmed = s.trim().replace(/^DNS:/, "").replace(/^IP Address:/, "");
        if (trimmed) sans.push(trimmed);
      });
    }

    res.json({
      hostname: cleanHost,
      valid,
      subject: parseCertField(cert.subject as any),
      issuer: parseCertField(cert.issuer as any),
      validFrom,
      validTo,
      daysLeft,
      fingerprint: cert.fingerprint ?? "",
      sans,
      error: null,
    });
  } catch (err: any) {
    res.json({
      hostname: cleanHost,
      valid: false,
      subject: "",
      issuer: "",
      validFrom: "",
      validTo: "",
      daysLeft: 0,
      fingerprint: "",
      sans: [],
      error: err.message ?? "SSL 연결 실패",
    });
  }
});

export default router;
