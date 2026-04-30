import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db } from "../lib/db";
import { pushSubscriptions } from "@workspace/db";
import {
  SubscribePushBody,
  UnsubscribePushBody,
  TestPushBody,
} from "@workspace/api-zod";
import { pushReady, VAPID_PUBLIC_KEY, webpush } from "../lib/push";

const router: IRouter = Router();

// Allowlist of well-known web-push endpoint hosts. We refuse to store arbitrary
// URLs so /push/test cannot be turned into an HTTP fan-out / SSRF vector.
const PUSH_HOST_ALLOWLIST = [
  "fcm.googleapis.com",
  "android.googleapis.com",
  "updates.push.services.mozilla.com",
  "updates-autopush.stage.mozaws.net",
  "updates-autopush.dev.mozaws.net",
  "web.push.apple.com",
];

function isAllowedPushEndpoint(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:") return false;
    if (PUSH_HOST_ALLOWLIST.includes(u.hostname)) return true;
    // Microsoft WNS uses regional hosts like *.notify.windows.com
    if (u.hostname.endsWith(".notify.windows.com")) return true;
    if (u.hostname.endsWith(".push.apple.com")) return true;
    return false;
  } catch {
    return false;
  }
}

router.get("/vapid-public-key", (_req, res) => {
  res.json({ publicKey: VAPID_PUBLIC_KEY });
});

router.post("/subscribe", async (req, res) => {
  const parsed = SubscribePushBody.safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ error: "구독 정보가 올바르지 않습니다." });

  const { endpoint, p256dh, auth, ua } = parsed.data;
  if (!isAllowedPushEndpoint(endpoint))
    return res
      .status(400)
      .json({ error: "허용되지 않은 푸시 엔드포인트입니다." });
  const existing = await db
    .select()
    .from(pushSubscriptions)
    .where(eq(pushSubscriptions.endpoint, endpoint))
    .limit(1);
  if (existing.length > 0) {
    return res.status(201).json({
      id: existing[0].id,
      endpoint: existing[0].endpoint,
      ua: existing[0].ua,
      createdAt: existing[0].createdAt.toISOString(),
    });
  }
  const [row] = await db
    .insert(pushSubscriptions)
    .values({ endpoint, p256dh, auth, ua: ua ?? null })
    .returning();
  res.status(201).json({
    id: row.id,
    endpoint: row.endpoint,
    ua: row.ua,
    createdAt: row.createdAt.toISOString(),
  });
});

router.post("/unsubscribe", async (req, res) => {
  const parsed = UnsubscribePushBody.safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ error: "엔드포인트가 필요합니다." });
  await db
    .delete(pushSubscriptions)
    .where(eq(pushSubscriptions.endpoint, parsed.data.endpoint));
  res.status(204).end();
});

router.post("/test", async (req, res) => {
  if (!pushReady)
    return res
      .status(503)
      .json({ error: "푸시가 구성되지 않았습니다. (VAPID 키 누락)" });
  const parsed = TestPushBody.safeParse(req.body ?? {});
  if (!parsed.success)
    return res.status(400).json({ error: "잘못된 본문입니다." });
  const title = parsed.data.title ?? "HAEAN OS";
  const body = parsed.data.body ?? "테스트 알림입니다.";
  const url = parsed.data.url ?? "/";

  const subs = await db.select().from(pushSubscriptions);
  const payload = JSON.stringify({ title, body, url, tag: "haean-test" });
  let sent = 0;
  let failed = 0;
  let removed = 0;
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: s.endpoint,
            keys: { p256dh: s.p256dh, auth: s.auth },
          },
          payload,
        );
        sent++;
      } catch (err: any) {
        failed++;
        const sc = err?.statusCode;
        if (sc === 404 || sc === 410) {
          await db
            .delete(pushSubscriptions)
            .where(eq(pushSubscriptions.endpoint, s.endpoint))
            .catch(() => {});
          removed++;
        }
      }
    }),
  );
  res.json({ sent, failed, removed });
});

export default router;
