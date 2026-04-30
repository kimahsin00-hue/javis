import webpush from "web-push";
import { logger } from "./logger";

const PUB = process.env.VAPID_PUBLIC_KEY ?? "";
const PRIV = process.env.VAPID_PRIVATE_KEY ?? "";
const SUBJ = process.env.VAPID_SUBJECT ?? "mailto:operator@haean.nis.local";

export const pushReady = Boolean(PUB && PRIV);
if (pushReady) {
  webpush.setVapidDetails(SUBJ, PUB, PRIV);
} else {
  logger.warn("VAPID keys not configured — web push disabled");
}

export const VAPID_PUBLIC_KEY = PUB;
export { webpush };
