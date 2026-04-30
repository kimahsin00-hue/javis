import { openai } from "@workspace/integrations-openai-ai-server";

const MODEL = "gpt-4o-mini";
const MAX_TEXT_CHARS = 60_000;

export type FileAnalysisResult = {
  kind: "image" | "pdf" | "text";
  filename: string;
  bytes: number;
  preview: string;
  analysis: string;
  iocs: {
    ips: string[];
    domains: string[];
    urls: string[];
    hashes: string[];
    emails: string[];
    cves: string[];
  };
};

const REGEX = {
  ip: /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g,
  domain: /\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,24})\b/gi,
  url: /\bhttps?:\/\/[^\s<>"'`]+/gi,
  md5: /\b[a-f0-9]{32}\b/gi,
  sha1: /\b[a-f0-9]{40}\b/gi,
  sha256: /\b[a-f0-9]{64}\b/gi,
  email: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
  cve: /\bCVE-\d{4}-\d{4,7}\b/gi,
};

const PRIVATE_OR_RESERVED = (ip: string): boolean => {
  if (ip.startsWith("0.") || ip.startsWith("127.") || ip.startsWith("10.") || ip.startsWith("169.254.")) return true;
  if (ip.startsWith("192.168.") || ip.startsWith("224.") || ip.startsWith("255.")) return true;
  // 172.16.0.0 – 172.31.255.255
  const m = ip.match(/^172\.(\d+)\./);
  if (m) {
    const n = Number(m[1]);
    if (n >= 16 && n <= 31) return true;
  }
  return false;
};

const COMMON_TLDS_SUFFIX = /\.(com|net|org|io|kr|jp|cn|gov|edu|info|biz|us|uk|ru|de|fr|tv|me|co|app|dev|xyz|top|club|site|online|pro|mil|int)$/i;

function uniq<T>(arr: T[]): T[] {
  return [...new Set(arr)];
}

export function extractIocs(text: string): FileAnalysisResult["iocs"] {
  const ips = uniq(text.match(REGEX.ip) ?? []).filter((ip) => !PRIVATE_OR_RESERVED(ip));
  const urls = uniq(text.match(REGEX.url) ?? []);
  const urlHosts = new Set(
    urls
      .map((u) => {
        try {
          return new URL(u).hostname.toLowerCase();
        } catch {
          return null;
        }
      })
      .filter((h): h is string => !!h),
  );
  const allDomains = uniq(text.match(REGEX.domain) ?? []).map((d) => d.toLowerCase());
  // Filter: only keep "real" looking domains (match common TLD list) and not subset of urlHosts to avoid duplicates
  const domains = allDomains.filter(
    (d) => COMMON_TLDS_SUFFIX.test(d) && !urlHosts.has(d) && !d.match(/^\d+\.\d+\.\d+\.\d+$/),
  );
  const sha256 = uniq(text.match(REGEX.sha256) ?? []);
  const sha256Set = new Set(sha256.map((h) => h.toLowerCase()));
  const sha1 = uniq(text.match(REGEX.sha1) ?? []).filter((h) => !sha256Set.has(h.toLowerCase()));
  const sha1Set = new Set([...sha256Set, ...sha1.map((h) => h.toLowerCase())]);
  const md5 = uniq(text.match(REGEX.md5) ?? []).filter((h) => !sha1Set.has(h.toLowerCase()));
  const hashes = [...sha256, ...sha1, ...md5];
  const emails = uniq(text.match(REGEX.email) ?? []);
  const cves = uniq((text.match(REGEX.cve) ?? []).map((c) => c.toUpperCase()));
  return {
    ips: ips.slice(0, 50),
    domains: domains.slice(0, 50),
    urls: urls.slice(0, 50),
    hashes: hashes.slice(0, 50),
    emails: emails.slice(0, 50),
    cves: cves.slice(0, 50),
  };
}

const SYSTEM_TEXT = `당신은 한국어 보안 분석가입니다. 사용자가 업로드한 텍스트/로그 파일을 분석합니다.
다음 항목을 한국어로 간결하게 작성하세요:
1. 한 줄 요약 (이 파일이 무엇인지)
2. 주요 발견사항 (보안 관점, 의심스러운 활동, 오류 패턴 등 — bullet 3~6개)
3. 침해 지표(IOC) 평가 (정규식으로 자동 추출된 IP/도메인/해시/CVE를 어떻게 해석할지)
4. 권고사항 (분석가가 다음에 할 행동 — bullet 2~4개)
모르면 모른다고 하세요. 마크다운을 적극 활용하세요.`;

const SYSTEM_IMAGE = `당신은 한국어 보안 분석가입니다. 사용자가 업로드한 이미지(스크린샷, 다이어그램, 사진 등)를 분석합니다.
다음 항목을 한국어로 작성하세요:
1. 한 줄 요약 (이 이미지가 무엇인지)
2. 보이는 텍스트 추출 (OCR — 가능한 모든 텍스트를 그대로 옮겨주세요. 코드/명령/URL/IP/해시는 정확히)
3. 보안 관점 분석 (피싱 의심 단서, 명령줄 분석, 로그/에러 해석, UI에서 보이는 노출 정보 등)
4. 침해 지표(IOC) — 이미지 안의 IP/도메인/URL/해시/CVE/이메일 추출해서 나열
5. 권고사항
마크다운을 적극 활용하세요.`;

export async function analyzeText(args: {
  filename: string;
  bytes: number;
  text: string;
  question?: string;
  kind: "pdf" | "text";
}): Promise<FileAnalysisResult> {
  const trimmed = args.text.length > MAX_TEXT_CHARS ? args.text.slice(0, MAX_TEXT_CHARS) + "\n\n[…내용 잘림…]" : args.text;
  const iocs = extractIocs(args.text);
  const userBlock = `파일명: ${args.filename}
타입: ${args.kind.toUpperCase()}
크기: ${args.bytes} bytes

[자동 추출된 IOC 후보]
- IP: ${iocs.ips.slice(0, 10).join(", ") || "(없음)"}
- 도메인: ${iocs.domains.slice(0, 10).join(", ") || "(없음)"}
- URL: ${iocs.urls.slice(0, 10).join(", ") || "(없음)"}
- 해시: ${iocs.hashes.slice(0, 10).join(", ") || "(없음)"}
- 이메일: ${iocs.emails.slice(0, 10).join(", ") || "(없음)"}
- CVE: ${iocs.cves.slice(0, 10).join(", ") || "(없음)"}

${args.question ? `\n[사용자 질문] ${args.question}\n` : ""}

[파일 내용]
\`\`\`
${trimmed}
\`\`\``;

  const completion = await openai.chat.completions.create({
    model: MODEL,
    messages: [
      { role: "system", content: SYSTEM_TEXT },
      { role: "user", content: userBlock },
    ],
  });
  const analysis = completion.choices[0]?.message?.content ?? "분석 결과를 받지 못했습니다.";
  return {
    kind: args.kind,
    filename: args.filename,
    bytes: args.bytes,
    preview: trimmed.slice(0, 1200),
    analysis,
    iocs,
  };
}

export async function analyzeImage(args: {
  filename: string;
  bytes: number;
  buffer: Buffer;
  mimetype: string;
  question?: string;
}): Promise<FileAnalysisResult> {
  const dataUrl = `data:${args.mimetype};base64,${args.buffer.toString("base64")}`;
  const userText = `파일명: ${args.filename}\n크기: ${args.bytes} bytes${args.question ? `\n\n[사용자 질문] ${args.question}` : ""}`;
  const completion = await openai.chat.completions.create({
    model: MODEL,
    messages: [
      { role: "system", content: SYSTEM_IMAGE },
      {
        role: "user",
        content: [
          { type: "text", text: userText },
          { type: "image_url", image_url: { url: dataUrl } },
        ],
      },
    ],
  });
  const analysis = completion.choices[0]?.message?.content ?? "이미지 분석 결과를 받지 못했습니다.";
  // Re-run IOC extraction on the analysis output to pick up anything the model OCR'd
  const iocs = extractIocs(analysis);
  return {
    kind: "image",
    filename: args.filename,
    bytes: args.bytes,
    preview: `[이미지 ${args.mimetype} · ${args.bytes} bytes]`,
    analysis,
    iocs,
  };
}

export async function extractPdfText(buffer: Buffer): Promise<string> {
  // Use legacy build for Node.js
  const pdfjs: any = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const data = new Uint8Array(buffer);
  const loadingTask = pdfjs.getDocument({
    data,
    isEvalSupported: false,
    useSystemFonts: false,
    standardFontDataUrl: undefined,
    disableFontFace: true,
  });
  const doc = await loadingTask.promise;
  const pages: string[] = [];
  const maxPages = Math.min(doc.numPages, 30);
  for (let i = 1; i <= maxPages; i++) {
    const page = await doc.getPage(i);
    const textContent = await page.getTextContent();
    const strings = (textContent.items as any[])
      .map((it) => (typeof it.str === "string" ? it.str : ""))
      .filter(Boolean);
    pages.push(`--- 페이지 ${i} ---\n${strings.join(" ")}`);
  }
  await doc.destroy();
  return pages.join("\n\n");
}
