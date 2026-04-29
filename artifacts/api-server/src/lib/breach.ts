import crypto from "node:crypto";
import { logger } from "./logger";

export interface BreachCheckResult {
  breached: boolean;
  count: number;
  message: string;
}

export async function checkBreachedPassword(
  password: string,
): Promise<BreachCheckResult> {
  const sha1 = crypto
    .createHash("sha1")
    .update(password, "utf8")
    .digest("hex")
    .toUpperCase();
  const prefix = sha1.slice(0, 5);
  const suffix = sha1.slice(5);

  let res: Response;
  try {
    res = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`, {
      headers: { "Add-Padding": "true", "User-Agent": "JARVIS-Assistant/1.0" },
      signal: AbortSignal.timeout(10000),
    });
  } catch (err) {
    logger.warn({ err }, "HIBP fetch failed");
    throw new Error("HIBP 호출에 실패했습니다.");
  }

  if (!res.ok) {
    throw new Error(`HIBP 응답 오류: ${res.status}`);
  }

  const text = await res.text();
  const lines = text.split("\n");
  for (const line of lines) {
    const [hashSuffix, countStr] = line.trim().split(":");
    if (hashSuffix === suffix && countStr) {
      const count = parseInt(countStr, 10);
      if (count > 0) {
        return {
          breached: true,
          count,
          message: `이 비밀번호는 알려진 유출 데이터에 ${count.toLocaleString()}회 등장했습니다. 즉시 변경하세요.`,
        };
      }
    }
  }

  return {
    breached: false,
    count: 0,
    message: "알려진 유출 데이터에서 발견되지 않았습니다.",
  };
}
