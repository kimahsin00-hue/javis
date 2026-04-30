// Web Push subscription helpers (client-side).

const ENDPOINT_KEY = "zeze1.push.endpoint";

function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const b64 = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(b64);
  const arr = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i);
  return arr;
}

export function pushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

export async function getSavedEndpoint(): Promise<string | null> {
  try {
    return localStorage.getItem(ENDPOINT_KEY);
  } catch {
    return null;
  }
}

export async function subscribeToPush(): Promise<{
  ok: boolean;
  reason?: string;
}> {
  if (!pushSupported()) return { ok: false, reason: "이 브라우저는 푸시를 지원하지 않습니다." };

  const perm =
    Notification.permission === "default"
      ? await Notification.requestPermission()
      : Notification.permission;
  if (perm !== "granted") return { ok: false, reason: "알림 권한이 거부되었습니다." };

  const reg = await navigator.serviceWorker.ready;

  const keyRes = await fetch("/api/push/vapid-public-key");
  if (!keyRes.ok) return { ok: false, reason: "VAPID 공개키를 가져올 수 없습니다." };
  const { publicKey } = (await keyRes.json()) as { publicKey: string };
  if (!publicKey) return { ok: false, reason: "서버에 VAPID 키가 없습니다." };

  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey).buffer as ArrayBuffer,
    });
  }

  const json = sub.toJSON();
  const endpoint = sub.endpoint;
  const p256dh = (json.keys && json.keys.p256dh) ?? "";
  const auth = (json.keys && json.keys.auth) ?? "";
  if (!p256dh || !auth)
    return { ok: false, reason: "구독 키 추출 실패" };

  const res = await fetch("/api/push/subscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      endpoint,
      p256dh,
      auth,
      ua: navigator.userAgent.slice(0, 256),
    }),
  });
  if (!res.ok) return { ok: false, reason: "서버 등록 실패" };

  try {
    localStorage.setItem(ENDPOINT_KEY, endpoint);
  } catch {
    /* ignore */
  }
  return { ok: true };
}

export async function unsubscribeFromPush(): Promise<{ ok: boolean }> {
  if (!pushSupported()) return { ok: true };
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) {
      await fetch("/api/push/unsubscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint: sub.endpoint }),
      }).catch(() => null);
      await sub.unsubscribe().catch(() => null);
    }
    localStorage.removeItem(ENDPOINT_KEY);
  } catch {
    /* ignore */
  }
  return { ok: true };
}

export async function sendTestPush(): Promise<{ sent: number; failed: number }> {
  const res = await fetch("/api/push/test", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      title: "HAEAN OS",
      body: "푸시 테스트 알림이 정상 도착했습니다.",
      url: "/",
    }),
  });
  if (!res.ok) throw new Error("push test failed");
  return res.json();
}

export async function isCurrentlySubscribed(): Promise<boolean> {
  if (!pushSupported()) return false;
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    return Boolean(sub);
  } catch {
    return false;
  }
}
