export interface CalendarIntent {
  isCalendar: boolean;
  cleanedText: string;
  /** "strong": explicit calendar/schedule keyword. "normal": action keyword + time hint. "none": no match. */
  confidence: "strong" | "normal" | "none";
}

const KEYWORDS = [
  "캘린더", "일정", "스케줄", "예약", "약속", "미팅", "회의",
  "등록해", "추가해", "잡아", "잡아줘", "넣어", "넣어줘",
  "기록해", "메모해", "저장해",
];

const TIME_HINTS = [
  /\d{1,2}\s*월\s*\d{1,2}\s*일/,
  /\d{1,2}\s*시(\s*\d{1,2}\s*분)?/,
  /\d{1,2}:\d{2}/,
  /(오늘|내일|모레|글피|어제)/,
  /(다음|이번|다다음)\s*(주|달|월|요일)/,
  /(월|화|수|목|금|토|일)요일/,
];

const STRONG_KEYWORDS = ["캘린더", "일정", "스케줄"];

export function detectCalendarIntent(input: string, wakeWord = "자비스"): CalendarIntent {
  const text = (input ?? "").trim();
  if (!text) return { isCalendar: false, cleanedText: "", confidence: "none" };

  let cleaned = text;
  if (wakeWord) {
    const wakeRe = new RegExp(`^${escapeRe(wakeWord)}[\\s,!?]*`, "i");
    cleaned = cleaned.replace(wakeRe, "").trim();
  }

  const hasKeyword = KEYWORDS.some((k) => cleaned.includes(k));
  const hasStrongKeyword = STRONG_KEYWORDS.some((k) => cleaned.includes(k));
  const hasTime = TIME_HINTS.some((re) => re.test(cleaned));

  // strong: explicit calendar/schedule keyword + time hint (auto-register safe)
  // normal: action keyword + time hint (suggest, do not auto)
  // none: just the word "캘린더" alone is NOT enough — too easy to misfire on
  //       "내 캘린더 보여줘" / "캘린더 설정 알려줘".
  let confidence: CalendarIntent["confidence"] = "none";
  if (hasStrongKeyword && hasTime) confidence = "strong";
  else if (hasKeyword && hasTime) confidence = "normal";

  return { isCalendar: confidence !== "none", cleanedText: cleaned, confidence };
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
