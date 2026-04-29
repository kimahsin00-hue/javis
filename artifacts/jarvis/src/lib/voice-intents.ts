export type VoiceIntent =
  | { type: "tool"; tool: string; label: string; target?: string }
  | { type: "note"; content: string }
  | { type: "youtube"; query: string }
  | { type: "news"; query: string }
  | { type: "time" }
  | { type: "date" }
  | { type: "weather"; location?: string }
  | { type: "open_search"; query: string }
  | null;

interface ToolDef {
  id: string;
  label: string;
  keywords: string[];
}

// Keywords intentionally require multi-word context (e.g. "비밀번호 생성" not just "비밀번호")
// so chat phrases like "비밀번호 추천해줘" don't accidentally navigate to tools.
const TOOLS: ToolDef[] = [
  { id: "url", label: "URL 스캔", keywords: ["url 스캔", "url스캔", "유알엘 스캔", "url 검사", "url 분석", "url검사", "url분석", "url 페이지"] },
  { id: "phishing", label: "피싱 분석", keywords: ["피싱 분석", "피싱 검사", "피싱 페이지", "스미싱 분석", "피싱 도구"] },
  { id: "ip", label: "IP 조회", keywords: ["ip 조회", "ip조회", "아이피 조회", "아이피조회", "ip 검색", "아이피 검색", "ip 위치", "아이피 위치", "ip 페이지"] },
  { id: "dns", label: "DNS 조회", keywords: ["dns 조회", "dns조회", "디엔에스 조회", "dns 검색", "도메인 조회", "dns 페이지"] },
  { id: "ssl", label: "SSL 인증서", keywords: ["ssl 인증서", "ssl 검사", "https 인증서", "ssl 페이지", "인증서 확인"] },
  { id: "password", label: "비밀번호", keywords: ["비밀번호 생성", "패스워드 생성", "비밀번호 검사", "패스워드 검사", "비밀번호 페이지", "비밀번호 도구"] },
  { id: "hash", label: "해시 연산", keywords: ["해시 연산", "해쉬 연산", "해시 도구", "해시 페이지", "md5 계산", "sha256 계산"] },
  { id: "encode", label: "인코딩", keywords: ["인코딩 도구", "디코딩 도구", "base64 인코딩", "base64 디코딩", "인코딩 페이지", "url 인코딩"] },
  { id: "cve", label: "CVE 검색", keywords: ["cve 검색", "씨브이이 검색", "취약점 검색", "cve 페이지"] },
  { id: "breach", label: "유출 확인", keywords: ["유출 확인", "데이터 유출", "계정 유출", "유출 검사", "유출 페이지"] },
];

const NOTE_VERBS = [
  "메모해줘", "메모 해줘", "메모해", "메모 해", "메모로 남겨줘", "메모로 남겨",
  "기록해줘", "기록 해줘", "기록해", "기록 해", "적어줘", "노트해줘", "노트해",
];

const TIME_PATTERNS = ["지금 몇시", "지금 몇 시", "현재 시간", "지금 시간", "시간 알려줘", "몇시야", "몇 시야"];
const DATE_PATTERNS = ["오늘 날짜", "오늘 며칠", "지금 날짜", "오늘이 며칠", "오늘 무슨 요일", "오늘 요일"];
const WEATHER_PATTERNS = ["날씨", "오늘 날씨", "내일 날씨", "지금 날씨"];

function lower(s: string): string {
  return s.trim().toLowerCase();
}

export function detectIntent(rawText: string): VoiceIntent {
  const text = lower(rawText);
  if (!text) return null;

  // 1) Memo / note (must come first — strong "메모해줘" verb)
  for (const v of NOTE_VERBS) {
    const idx = text.lastIndexOf(v);
    if (idx >= 0) {
      const before = rawText.slice(0, idx).trim();
      const after = rawText.slice(idx + v.length).trim();
      const content = (before || after).replace(/^[,\s:이라고이라]+/, "").trim();
      if (content) return { type: "note", content };
    }
  }

  // 2) Tool keyword (multi-word; runs before news/youtube so phrasings like
  //    "비밀번호 생성 페이지 열어줘" are not eaten by other intents)
  const sortedTools = [...TOOLS].sort(
    (a, b) =>
      Math.max(...b.keywords.map((k) => k.length)) -
      Math.max(...a.keywords.map((k) => k.length)),
  );
  for (const tool of sortedTools) {
    for (const kw of tool.keywords) {
      if (text.includes(kw)) {
        const idx = text.indexOf(kw);
        const after = rawText.slice(idx + kw.length).trim();
        const target = after
          .replace(/^(좀|해줘|해|가자|이동|이동해|열어|열어줘|시작|시작해|실행|실행해줘|페이지)+/g, "")
          .trim();
        return { type: "tool", tool: tool.id, label: tool.label, target: target || undefined };
      }
    }
  }

  // 3) YouTube playback (preserve "노래" only when it's a trailing verb-ish word)
  const ytMatch = rawText.match(/유튜브(?:로|에서)?\s*(.+?)\s*(틀어줘|틀어|재생해줘|재생|찾아줘|검색해줘|검색|보여줘)\s*\.?$/);
  if (ytMatch && ytMatch[1]) {
    return { type: "youtube", query: ytMatch[1].trim() };
  }
  if (/^유튜브/.test(text) && /(틀어|재생|검색|보여)/.test(text)) {
    const q = rawText
      .replace(/^유튜브(로|에서)?/g, "")
      .replace(/(틀어줘|틀어|재생해줘|재생|찾아줘|검색해줘|검색|보여줘)\s*\.?$/g, "")
      .trim();
    if (q) return { type: "youtube", query: q };
  }

  // 4) News — require an explicit news verb to avoid false positives
  if (/(뉴스 요약|뉴스.*알려|뉴스.*보여|주요\s*뉴스|오늘.*뉴스|뉴스 보여|뉴스 알려)/.test(text)) {
    const m = rawText.match(/(.+?)\s*뉴스/);
    return { type: "news", query: (m?.[1] ?? "오늘 주요").trim() };
  }

  // 5) Time / date
  if (TIME_PATTERNS.some((p) => text.includes(p))) return { type: "time" };
  if (DATE_PATTERNS.some((p) => text.includes(p))) return { type: "date" };

  // 6) Weather
  if (WEATHER_PATTERNS.some((p) => text.includes(p))) {
    const locMatch = rawText.match(/(.+?)\s*날씨/);
    return { type: "weather", location: locMatch?.[1]?.trim() };
  }

  // 7) "검색해줘 X" / "X 찾아줘" — explicit search verb at the end
  const searchMatch =
    rawText.match(/(.+?)(을|를)?\s*(구글에서|구글로)?\s*(검색해줘|찾아줘)\s*\.?$/);
  if (searchMatch && searchMatch[1] && searchMatch[1].trim().length > 1) {
    return { type: "open_search", query: searchMatch[1].trim() };
  }

  return null;
}

export function formatTimeNow(): string {
  const now = new Date();
  const fmt = new Intl.DateTimeFormat("ko-KR", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Seoul",
  });
  return fmt.format(now);
}

export function formatDateNow(): string {
  const now = new Date();
  const fmt = new Intl.DateTimeFormat("ko-KR", {
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "long",
    timeZone: "Asia/Seoul",
  });
  return fmt.format(now);
}
