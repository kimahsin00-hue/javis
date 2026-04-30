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

export async function parseCalendarNl(
  text: string,
  nowIso?: string,
): Promise<{
  ok: boolean;
  title: string | null;
  startAt: string | null;
  endAt: string | null;
  location: string | null;
  notes: string | null;
  message: string;
}> {
  const now = nowIso && !isNaN(new Date(nowIso).getTime()) ? new Date(nowIso) : new Date();
  const nowKst = new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "long",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(now);

  const completion = await openai.chat.completions.create(
    {
    model: MODEL,
    response_format: { type: "json_object" },
    messages: [
      {
        role: "system",
        content: `당신은 한국어 자연어 일정 등록 요청을 분석합니다. 현재 시각(Asia/Seoul): ${nowKst} (ISO: ${now.toISOString()}).
입력에서 일정 제목, 시작 시각, 종료 시각(있으면), 장소(있으면)를 추출합니다.
시각은 절대로 KST(+09:00) 기준 ISO 8601 문자열로 반환합니다 (예: 2026-05-12T10:20:00+09:00).
"내일", "다음주 화요일" 같은 상대 표현은 위 현재 시각을 기준으로 계산합니다.
시간이 명시되지 않으면 09:00 KST로 가정합니다.
종료 시각이 명시되지 않으면 endAt은 null.

반드시 JSON으로 응답:
{
  "ok": true|false,
  "title": "한국어 제목",
  "startAt": "ISO8601",
  "endAt": null | "ISO8601",
  "location": null | "장소",
  "notes": null | "추가 메모",
  "message": "한국어 안내문 (등록 확인 요청 형식)"
}

ok=false인 경우: 시간 정보를 도출할 수 없을 때. message에 무엇이 부족한지 한국어로 설명.

예시:
- "5월 12일 10시20분 병원 예약" -> ok:true, title:"병원 예약", startAt:"2026-05-12T10:20:00+09:00"
- "내일 오후 3시 강남에서 미팅" -> ok:true, title:"미팅", startAt:"<내일>T15:00:00+09:00", location:"강남"
- "회의 잡아줘" -> ok:false, message:"언제로 잡을까요? 날짜와 시간을 알려주세요."`,
      },
      { role: "user", content: text },
    ],
    },
    { timeout: 15_000 },
  );
  const content = completion.choices[0]?.message?.content ?? "{}";
  let parsed: any;
  try {
    parsed = JSON.parse(content);
  } catch {
    parsed = {};
  }

  const ok = parsed.ok === true && typeof parsed.startAt === "string";
  const startIso =
    typeof parsed.startAt === "string" && !isNaN(new Date(parsed.startAt).getTime())
      ? new Date(parsed.startAt).toISOString()
      : null;
  const endIso =
    typeof parsed.endAt === "string" && !isNaN(new Date(parsed.endAt).getTime())
      ? new Date(parsed.endAt).toISOString()
      : null;

  return {
    ok: ok && !!startIso,
    title: typeof parsed.title === "string" && parsed.title.trim() ? parsed.title.trim().slice(0, 200) : null,
    startAt: startIso,
    endAt: endIso,
    location: typeof parsed.location === "string" ? parsed.location.slice(0, 200) : null,
    notes: typeof parsed.notes === "string" ? parsed.notes.slice(0, 500) : null,
    message: typeof parsed.message === "string" ? parsed.message : "일정을 분석했습니다.",
  };
}
