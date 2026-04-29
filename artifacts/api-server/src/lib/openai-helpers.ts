import { openai } from "@workspace/integrations-openai-ai-server";

const MODEL = "gpt-4o-mini";

export async function analyzePhishing(text: string): Promise<{
  verdict: "safe" | "suspicious" | "likely_phishing";
  confidence: number;
  indicators: string[];
  recommendation: string;
  summary: string;
}> {
  const completion = await openai.chat.completions.create({
    model: MODEL,
    response_format: { type: "json_object" },
    messages: [
      {
        role: "system",
        content: `당신은 한국어 보안 분석 전문가입니다. 사용자가 제공한 메시지/이메일/문자가 피싱·스미싱·사회공학 공격인지 판정합니다.
반드시 JSON으로만 응답: {"verdict":"safe"|"suspicious"|"likely_phishing","confidence":0.0~1.0,"indicators":["한국어 지표1","..."],"recommendation":"한국어 권고","summary":"한국어 요약"}.
지표는 구체적인 한국어 단서(긴급함 유도, 의심 URL, 금전 요구, 비정상 발신자, 첨부파일 등)를 나열하세요.`,
      },
      { role: "user", content: text },
    ],
  });
  const content = completion.choices[0]?.message?.content ?? "{}";
  let parsed: any;
  try {
    parsed = JSON.parse(content);
  } catch {
    parsed = {};
  }
  return {
    verdict: ["safe", "suspicious", "likely_phishing"].includes(parsed.verdict)
      ? parsed.verdict
      : "suspicious",
    confidence:
      typeof parsed.confidence === "number"
        ? Math.min(1, Math.max(0, parsed.confidence))
        : 0.5,
    indicators: Array.isArray(parsed.indicators)
      ? parsed.indicators.map(String).slice(0, 12)
      : [],
    recommendation:
      typeof parsed.recommendation === "string"
        ? parsed.recommendation
        : "주의가 필요합니다. 링크나 첨부파일을 열지 마세요.",
    summary:
      typeof parsed.summary === "string" ? parsed.summary : "분석을 완료했습니다.",
  };
}

export async function quickResolve(text: string): Promise<{
  action: {
    type: "open_url" | "open_urls" | "search" | "security_tool" | "none";
    urls: string[];
    query: string | null;
    tool: string | null;
    target: string | null;
  };
  message: string;
}> {
  const completion = await openai.chat.completions.create({
    model: MODEL,
    response_format: { type: "json_object" },
    messages: [
      {
        role: "system",
        content: `당신은 한국어 명령어를 해석하여 실행 가능한 동작을 결정하는 라우터입니다.
가능한 동작 type:
- "open_url": 단일 URL을 새 탭으로 열기 (urls 배열에 1개)
- "open_urls": 여러 URL 동시에 열기 (urls 배열에 다수)
- "search": 웹 검색 (query 필수, 기본 google)
- "security_tool": 내장 보안 도구로 라우팅 (tool: "url-scan"|"phishing"|"password-check"|"password-generate"|"hash"|"encode"|"cve"|"breach", target: 도구에 전달할 입력값)
- "none": 해당 없음

반드시 JSON: {"action":{"type":"...","urls":[],"query":null,"tool":null,"target":null},"message":"한국어 안내문"}.
예시:
- "유튜브 켜줘" -> open_url, urls:["https://www.youtube.com"], message:"유튜브를 엽니다."
- "코딩 시작 매크로" -> none (매크로는 클라이언트가 별도 처리)
- "리액트 검색해줘" -> search, query:"리액트"
- "https://example.com 안전한지 봐" -> security_tool, tool:"url-scan", target:"https://example.com"
- "이 비밀번호 강도 봐: hunter2" -> security_tool, tool:"password-check", target:"hunter2"
- "CVE-2024-1234 알려줘" -> security_tool, tool:"cve", target:"CVE-2024-1234"`,
      },
      { role: "user", content: text },
    ],
  });
  const content = completion.choices[0]?.message?.content ?? "{}";
  let parsed: any;
  try {
    parsed = JSON.parse(content);
  } catch {
    parsed = {};
  }
  const a = parsed.action ?? {};
  const type = ["open_url", "open_urls", "search", "security_tool", "none"].includes(a.type)
    ? a.type
    : "none";
  return {
    action: {
      type,
      urls: Array.isArray(a.urls) ? a.urls.map(String).slice(0, 8) : [],
      query: typeof a.query === "string" ? a.query : null,
      tool: typeof a.tool === "string" ? a.tool : null,
      target: typeof a.target === "string" ? a.target : null,
    },
    message: typeof parsed.message === "string" ? parsed.message : "처리했습니다.",
  };
}
