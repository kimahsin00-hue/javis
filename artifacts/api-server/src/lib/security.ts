import crypto from "node:crypto";

const SUSPICIOUS_TLDS = new Set([
  "zip", "mov", "country", "kim", "review", "men", "click", "loan", "work",
  "top", "tk", "ml", "ga", "cf", "gq", "xyz", "rest", "support",
]);

const PHISHING_KEYWORDS = [
  "login", "verify", "account", "secure", "update", "confirm", "wallet",
  "bank", "paypal", "apple", "icloud", "microsoft", "office365", "naver",
  "kakao", "kbstar", "shinhan", "wooribank", "coupang", "본인인증", "인증",
  "보안", "확인", "결제", "환불", "입금", "출금",
];

export interface UrlRisk {
  level: "reason" | "low" | "medium" | "high" | "critical";
  label: string;
  detail: string;
}

export interface UrlScanResult {
  url: string;
  normalizedUrl: string;
  host: string;
  scheme: string;
  score: number;
  verdict: "safe" | "suspicious" | "dangerous";
  risks: UrlRisk[];
  summary: string;
}

export function scanUrl(input: string): UrlScanResult {
  const risks: UrlRisk[] = [];
  let score = 0;

  let raw = input.trim();
  if (!/^[a-z]+:\/\//i.test(raw)) raw = `http://${raw}`;

  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return {
      url: input,
      normalizedUrl: input,
      host: "",
      scheme: "",
      score: 100,
      verdict: "dangerous",
      risks: [
        {
          level: "critical",
          label: "잘못된 URL",
          detail: "URL 형식이 올바르지 않습니다.",
        },
      ],
      summary: "URL 형식 오류",
    };
  }

  const host = url.hostname.toLowerCase();
  const scheme = url.protocol.replace(":", "");

  if (scheme === "http") {
    score += 15;
    risks.push({
      level: "medium",
      label: "암호화되지 않은 연결 (HTTP)",
      detail: "TLS 암호화가 적용되지 않아 통신이 노출될 수 있습니다.",
    });
  } else if (scheme !== "https") {
    score += 30;
    risks.push({
      level: "high",
      label: `비표준 스킴 (${scheme})`,
      detail: `웹 트래픽으로 사용되지 않는 ${scheme} 프로토콜입니다.`,
    });
  }

  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
    score += 35;
    risks.push({
      level: "high",
      label: "도메인 대신 IP 주소 사용",
      detail: "정상 서비스는 보통 도메인 이름을 사용합니다.",
    });
  }

  if (host.includes("xn--")) {
    score += 25;
    risks.push({
      level: "high",
      label: "Punycode 도메인 (IDN homograph)",
      detail: "유사 문자로 위조된 도메인일 수 있습니다.",
    });
  }

  const tld = host.split(".").pop() ?? "";
  if (SUSPICIOUS_TLDS.has(tld)) {
    score += 20;
    risks.push({
      level: "medium",
      label: `의심스러운 TLD (.${tld})`,
      detail: "악성 캠페인에서 자주 사용되는 도메인입니다.",
    });
  }

  if (host.length > 40) {
    score += 10;
    risks.push({
      level: "low",
      label: "비정상적으로 긴 호스트명",
      detail: `호스트 길이 ${host.length}자.`,
    });
  }

  const dashCount = (host.match(/-/g) ?? []).length;
  if (dashCount >= 3) {
    score += 10;
    risks.push({
      level: "low",
      label: "다수의 하이픈 사용",
      detail: `호스트명에 하이픈이 ${dashCount}개 포함되어 있습니다.`,
    });
  }

  const subdomains = host.split(".").length - 2;
  if (subdomains >= 4) {
    score += 10;
    risks.push({
      level: "low",
      label: "과도한 서브도메인",
      detail: `서브도메인 깊이 ${subdomains}.`,
    });
  }

  const fullText = `${host}${url.pathname}${url.search}`.toLowerCase();
  const matchedKeywords = PHISHING_KEYWORDS.filter((k) =>
    fullText.includes(k.toLowerCase()),
  );
  if (matchedKeywords.length > 0) {
    score += Math.min(30, matchedKeywords.length * 8);
    risks.push({
      level: "medium",
      label: "피싱 의심 키워드 포함",
      detail: `발견: ${matchedKeywords.slice(0, 5).join(", ")}`,
    });
  }

  if (url.username || url.password) {
    score += 25;
    risks.push({
      level: "high",
      label: "URL에 자격 증명 포함",
      detail: "URL에 사용자명/비밀번호가 포함되어 있습니다 (피싱 위장 가능).",
    });
  }

  if (url.search.length > 200) {
    score += 5;
    risks.push({
      level: "low",
      label: "긴 쿼리 파라미터",
      detail: `${url.search.length}자.`,
    });
  }

  const port = url.port;
  if (port && !["80", "443", "8080", "8443"].includes(port)) {
    score += 10;
    risks.push({
      level: "low",
      label: `비표준 포트 (${port})`,
      detail: "일반적이지 않은 포트입니다.",
    });
  }

  score = Math.min(100, Math.max(0, score));
  const verdict =
    score >= 60 ? "dangerous" : score >= 30 ? "suspicious" : "safe";

  const summary =
    verdict === "dangerous"
      ? "위험: 방문하지 마십시오."
      : verdict === "suspicious"
        ? "주의: 추가 검증이 필요합니다."
        : "특이 사항 없음.";

  if (risks.length === 0) {
    risks.push({
      level: "reason",
      label: "특이사항 없음",
      detail: "정적 휴리스틱 검사에서 위험 신호를 발견하지 못했습니다.",
    });
  }

  return {
    url: input,
    normalizedUrl: url.toString(),
    host,
    scheme,
    score,
    verdict,
    risks,
    summary,
  };
}

const COMMON_PASSWORDS = new Set([
  "password", "123456", "12345678", "qwerty", "abc123", "111111",
  "password1", "admin", "letmein", "welcome", "monkey", "1234567",
  "iloveyou", "passw0rd", "qwerty123", "1q2w3e4r", "asdf1234",
]);

export interface PasswordCheckResult {
  score: number;
  label: string;
  entropyBits: number;
  crackTime: string;
  suggestions: string[];
}

export function checkPassword(password: string): PasswordCheckResult {
  const len = password.length;
  let charsetSize = 0;
  if (/[a-z]/.test(password)) charsetSize += 26;
  if (/[A-Z]/.test(password)) charsetSize += 26;
  if (/[0-9]/.test(password)) charsetSize += 10;
  if (/[^a-zA-Z0-9]/.test(password)) charsetSize += 33;
  const entropyBits = charsetSize > 0 ? len * Math.log2(charsetSize) : 0;

  const suggestions: string[] = [];
  if (len < 12) suggestions.push("최소 12자 이상 사용하세요.");
  if (!/[A-Z]/.test(password)) suggestions.push("대문자를 포함하세요.");
  if (!/[a-z]/.test(password)) suggestions.push("소문자를 포함하세요.");
  if (!/[0-9]/.test(password)) suggestions.push("숫자를 포함하세요.");
  if (!/[^a-zA-Z0-9]/.test(password))
    suggestions.push("기호(!@#$ 등)를 포함하세요.");
  if (COMMON_PASSWORDS.has(password.toLowerCase())) {
    suggestions.push("매우 흔한 비밀번호입니다. 즉시 변경하세요.");
  }
  if (/(.)\1{2,}/.test(password))
    suggestions.push("반복되는 문자를 피하세요.");
  if (/^[0-9]+$/.test(password)) suggestions.push("숫자만으로 구성된 비밀번호는 약합니다.");

  let score: number;
  if (COMMON_PASSWORDS.has(password.toLowerCase())) score = 0;
  else if (entropyBits < 28) score = 0;
  else if (entropyBits < 40) score = 1;
  else if (entropyBits < 60) score = 2;
  else if (entropyBits < 80) score = 3;
  else score = 4;

  const label = ["매우 약함", "약함", "보통", "강함", "매우 강함"][score]!;

  // Estimate crack time at 10^10 guesses/sec (modern GPU)
  const guesses = Math.pow(2, entropyBits);
  const seconds = guesses / 1e10;
  const crackTime = formatDuration(seconds);

  if (suggestions.length === 0) {
    suggestions.push("훌륭합니다. 정기적으로 갱신하세요.");
  }

  return { score, label, entropyBits, crackTime, suggestions };
}

function formatDuration(seconds: number): string {
  if (!isFinite(seconds) || seconds > 1e15) return "수억 년 이상";
  if (seconds < 1) return "1초 미만";
  if (seconds < 60) return `${Math.round(seconds)}초`;
  const minutes = seconds / 60;
  if (minutes < 60) return `${Math.round(minutes)}분`;
  const hours = minutes / 60;
  if (hours < 24) return `${Math.round(hours)}시간`;
  const days = hours / 24;
  if (days < 365) return `${Math.round(days)}일`;
  const years = days / 365;
  if (years < 1000) return `${Math.round(years)}년`;
  if (years < 1e6) return `${Math.round(years / 1000)}천년`;
  if (years < 1e9) return `${Math.round(years / 1e6)}백만년`;
  return `${Math.round(years / 1e9)}십억년`;
}

export interface GenerateOpts {
  length?: number;
  useSymbols?: boolean;
  useNumbers?: boolean;
  useUppercase?: boolean;
  useLowercase?: boolean;
  avoidAmbiguous?: boolean;
}

export function generatePassword(opts: GenerateOpts = {}): {
  password: string;
  entropyBits: number;
} {
  const length = Math.min(128, Math.max(8, opts.length ?? 20));
  const useSymbols = opts.useSymbols ?? true;
  const useNumbers = opts.useNumbers ?? true;
  const useUppercase = opts.useUppercase ?? true;
  const useLowercase = opts.useLowercase ?? true;
  const avoidAmbiguous = opts.avoidAmbiguous ?? true;

  let lower = "abcdefghijklmnopqrstuvwxyz";
  let upper = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  let digits = "0123456789";
  let symbols = "!@#$%^&*()-_=+[]{};:,.<>/?";

  if (avoidAmbiguous) {
    lower = lower.replace(/[lo]/g, "");
    upper = upper.replace(/[IO]/g, "");
    digits = digits.replace(/[01]/g, "");
  }

  let pool = "";
  if (useLowercase) pool += lower;
  if (useUppercase) pool += upper;
  if (useNumbers) pool += digits;
  if (useSymbols) pool += symbols;
  if (pool.length === 0) pool = lower + upper + digits;

  const out: string[] = [];
  const buf = crypto.randomBytes(length * 2);
  for (let i = 0; i < length; i++) {
    const idx = buf.readUInt16BE(i * 2) % pool.length;
    out.push(pool[idx]!);
  }
  const password = out.join("");
  const entropyBits = length * Math.log2(pool.length);
  return { password, entropyBits };
}

export function computeHashes(
  text: string,
  algorithms: ("md5" | "sha1" | "sha256" | "sha512")[],
): Record<string, string> {
  const results: Record<string, string> = {};
  for (const algo of algorithms) {
    results[algo] = crypto.createHash(algo).update(text, "utf8").digest("hex");
  }
  return results;
}

export type EncodeOp =
  | "base64-encode"
  | "base64-decode"
  | "url-encode"
  | "url-decode"
  | "hex-encode"
  | "hex-decode";

export function encodeText(text: string, op: EncodeOp): string {
  switch (op) {
    case "base64-encode":
      return Buffer.from(text, "utf8").toString("base64");
    case "base64-decode":
      return Buffer.from(text, "base64").toString("utf8");
    case "url-encode":
      return encodeURIComponent(text);
    case "url-decode":
      return decodeURIComponent(text);
    case "hex-encode":
      return Buffer.from(text, "utf8").toString("hex");
    case "hex-decode":
      return Buffer.from(text, "hex").toString("utf8");
  }
}
