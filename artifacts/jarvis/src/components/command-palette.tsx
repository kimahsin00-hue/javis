import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import {
  Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput,
  CommandItem, CommandList, CommandSeparator,
} from "@/components/ui/command";
import {
  Activity, Wrench, Newspaper, Database, Crosshair, FileText, Zap, Settings,
  Bell, Sparkles, Loader2, History, CalendarDays, StickyNote,
} from "lucide-react";
import { isSafeHttpUrl, openExternal } from "@/lib/url-safe";
import {
  useListIocs, useListShortcuts, useListMacros, useListEvents,
} from "@workspace/api-client-react";
import { loadNotes, type Note } from "@/lib/notes-store";
import { loadHistory, loadHistoryCached, pushHistory, clearHistory } from "@/lib/palette-history";

interface PageEntry {
  path: string;
  label: string;
  hint: string;
  icon: React.ReactNode;
  keywords: string[];
}

const PAGES: PageEntry[] = [
  { path: "/",          label: "메인 콘솔",        hint: "HUD 대시보드 / 채팅", icon: <Activity className="w-4 h-4" />,    keywords: ["hud", "console", "dashboard", "chat", "메인", "대시보드", "콘솔", "채팅"] },
  { path: "/calendar",  label: "캘린더",           hint: "일정·예약",           icon: <CalendarDays className="w-4 h-4" />, keywords: ["calendar", "schedule", "일정", "캘린더", "스케줄", "예약", "약속"] },
  { path: "/tools",     label: "보안 도구",        hint: "IP/DNS/SSL/해시/CVE", icon: <Wrench className="w-4 h-4" />,      keywords: ["tools", "도구", "ip", "dns", "ssl", "hash", "cve", "보안"] },
  { path: "/news",      label: "보안 뉴스",        hint: "RSS + CVE 인텔",      icon: <Newspaper className="w-4 h-4" />,   keywords: ["news", "뉴스", "intel", "rss", "cve", "보안뉴스"] },
  { path: "/watchlist", label: "키워드 워치리스트", hint: "알림 + 매치 기록",    icon: <Bell className="w-4 h-4" />,        keywords: ["watchlist", "워치", "watch", "알림", "키워드", "notify"] },
  { path: "/ioc",       label: "IOC 관리",         hint: "침해지표 CRUD",       icon: <Database className="w-4 h-4" />,    keywords: ["ioc", "indicator", "침해지표"] },
  { path: "/lab",       label: "Pentest Lab",      hint: "시나리오 + 페이로드", icon: <Crosshair className="w-4 h-4" />,   keywords: ["lab", "pentest", "xss", "ssti", "nmap", "msf", "실습"] },
  { path: "/notes",     label: "노트",             hint: "스크래치패드 + 템플릿", icon: <FileText className="w-4 h-4" />,  keywords: ["notes", "노트", "memo", "메모", "scratch"] },
  { path: "/shortcuts", label: "단축어",           hint: "트리거 + 매크로",     icon: <Zap className="w-4 h-4" />,         keywords: ["shortcuts", "단축어", "단축키", "macro", "매크로", "trigger"] },
  { path: "/settings",  label: "환경설정",         hint: "페르소나/음성/테마",  icon: <Settings className="w-4 h-4" />,    keywords: ["settings", "설정", "환경", "persona", "voice", "theme", "tts"] },
];

type QuickResolveAction = {
  type: "open_url" | "open_urls" | "search" | "security_tool" | "none";
  urls: string[];
  query: string | null;
  tool: string | null;
  target: string | null;
};

interface QuickResolveResp {
  action?: QuickResolveAction;
  message?: string;
}

const TOOL_ROUTE: Record<string, string> = {
  "url-scan": "/tools/url-scan",
  "phishing": "/tools/phishing",
  "password-check": "/tools/password-check",
  "password-generate": "/tools/password-generate",
  "hash": "/tools/hash",
  "encode": "/tools/encode",
  "cve": "/tools/cve",
  "breach": "/tools/breach",
};

const fmtKst = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hour12: false,
});

export function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const [, navigate] = useLocation();
  const [query, setQuery] = useState("");
  const [resolving, setResolving] = useState(false);
  const [aiResult, setAiResult] = useState<QuickResolveResp | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [history, setHistory] = useState<string[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);

  const { data: iocs } = useListIocs();
  const { data: shortcuts } = useListShortcuts();
  const { data: macros } = useListMacros();
  const { data: events } = useListEvents();

  useEffect(() => {
    if (!open) {
      setQuery("");
      setAiResult(null);
      setAiError(null);
      setResolving(false);
    } else {
      // Render cached immediately, then refresh from server.
      setHistory(loadHistoryCached());
      setNotes(loadNotes());
      void loadHistory().then(setHistory).catch(() => {});
    }
  }, [open]);

  const close = () => onOpenChange(false);

  const goto = (path: string) => {
    close();
    navigate(path);
  };

  const askAI = async () => {
    const text = query.trim();
    if (!text) return;
    setResolving(true);
    setAiError(null);
    setAiResult(null);
    try {
      const base = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
      const r = await fetch(`${base}/api/quick-resolve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      const j = (await r.json().catch(() => ({}))) as QuickResolveResp & { error?: string };
      if (!r.ok) {
        setAiError(j.error ?? "명령 해석 실패");
      } else {
        setAiResult(j);
        const next = await pushHistory(text);
        setHistory(next);
      }
    } catch (e: any) {
      setAiError(e?.message ?? "네트워크 오류");
    } finally {
      setResolving(false);
    }
  };

  const trimmedQuery = query.trim().toLowerCase();

  // Filter helpers
  const matchedIocs = useMemo(() => {
    if (!trimmedQuery || !iocs) return [];
    return iocs
      .filter(
        (i) =>
          i.value.toLowerCase().includes(trimmedQuery) ||
          (i.notes?.toLowerCase().includes(trimmedQuery) ?? false) ||
          i.type.toLowerCase().includes(trimmedQuery),
      )
      .slice(0, 6);
  }, [iocs, trimmedQuery]);

  const matchedNotes = useMemo(() => {
    if (!trimmedQuery) return [];
    return notes
      .filter((n) => n.content.toLowerCase().includes(trimmedQuery))
      .slice(0, 6);
  }, [notes, trimmedQuery]);

  const matchedShortcuts = useMemo(() => {
    if (!trimmedQuery || !shortcuts) return [];
    return shortcuts
      .filter(
        (s) =>
          s.trigger.toLowerCase().includes(trimmedQuery) ||
          (s.label?.toLowerCase().includes(trimmedQuery) ?? false),
      )
      .slice(0, 6);
  }, [shortcuts, trimmedQuery]);

  const matchedMacros = useMemo(() => {
    if (!trimmedQuery || !macros) return [];
    return macros
      .filter((m) => m.name.toLowerCase().includes(trimmedQuery))
      .slice(0, 6);
  }, [macros, trimmedQuery]);

  const matchedEvents = useMemo(() => {
    if (!trimmedQuery || !events) return [];
    return events
      .filter(
        (e) =>
          e.title.toLowerCase().includes(trimmedQuery) ||
          (e.location?.toLowerCase().includes(trimmedQuery) ?? false) ||
          (e.notes?.toLowerCase().includes(trimmedQuery) ?? false),
      )
      .slice(0, 6);
  }, [events, trimmedQuery]);

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <Command shouldFilter={true} className="bg-background">
        <CommandInput
          placeholder="페이지 / IOC / 노트 / 일정 검색 또는 자연어 명령... (⌘+Enter 자연어 해석)"
          value={query}
          onValueChange={setQuery}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              void askAI();
            }
          }}
        />
        <CommandList>
          <CommandEmpty>
            <div className="px-3 py-6 text-center space-y-2">
              <div className="text-sm text-muted-foreground">일치하는 항목이 없습니다.</div>
              {query.trim() && (
                <button
                  onClick={askAI}
                  disabled={resolving}
                  className="inline-flex items-center gap-2 px-3 py-1.5 text-xs uppercase tracking-wider border border-amber-500/40 text-amber-300 hover:bg-amber-500/10"
                >
                  {resolving ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                  자연어로 해석하기
                </button>
              )}
            </div>
          </CommandEmpty>

          {!trimmedQuery && history.length > 0 && (
            <>
              <CommandGroup heading="최근 명령">
                {history.map((h, i) => (
                  <CommandItem
                    key={`hist-${i}`}
                    value={`__hist__ ${h}`}
                    onSelect={() => {
                      setQuery(h);
                    }}
                  >
                    <History className="w-4 h-4 mr-2 text-muted-foreground" />
                    <span className="flex-1 truncate">{h}</span>
                  </CommandItem>
                ))}
                <CommandItem
                  value="__hist_clear__"
                  onSelect={() => {
                    void clearHistory();
                    setHistory([]);
                  }}
                  className="text-[10px] text-muted-foreground/70"
                >
                  <span className="ml-6">기록 지우기</span>
                </CommandItem>
              </CommandGroup>
              <CommandSeparator />
            </>
          )}

          <CommandGroup heading="페이지 이동">
            {PAGES.map((p) => (
              <CommandItem
                key={p.path}
                value={`${p.label} ${p.hint} ${p.keywords.join(" ")}`}
                onSelect={() => goto(p.path)}
              >
                <span className="text-primary mr-2">{p.icon}</span>
                <span className="flex-1">{p.label}</span>
                <span className="text-[10px] text-muted-foreground ml-2">{p.hint}</span>
              </CommandItem>
            ))}
          </CommandGroup>

          {matchedEvents.length > 0 && (
            <>
              <CommandSeparator />
              <CommandGroup heading="일정">
                {matchedEvents.map((ev) => (
                  <CommandItem
                    key={`ev-${ev.id}`}
                    value={`event-${ev.id} ${ev.title} ${ev.location ?? ""}`}
                    onSelect={() => goto("/calendar")}
                  >
                    <CalendarDays className="w-4 h-4 mr-2 text-primary" />
                    <span className="flex-1 truncate">{ev.title}</span>
                    <span className="text-[10px] text-muted-foreground ml-2 font-mono">
                      {fmtKst.format(new Date(ev.startAt))}
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </>
          )}

          {matchedIocs.length > 0 && (
            <>
              <CommandSeparator />
              <CommandGroup heading="IOC">
                {matchedIocs.map((i) => (
                  <CommandItem
                    key={`ioc-${i.id}`}
                    value={`ioc-${i.id} ${i.value} ${i.type}`}
                    onSelect={() => goto("/ioc")}
                  >
                    <Database className="w-4 h-4 mr-2 text-primary" />
                    <span className="flex-1 truncate font-mono text-xs">{i.value}</span>
                    <span className="text-[10px] text-muted-foreground ml-2 uppercase">{i.type}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </>
          )}

          {matchedNotes.length > 0 && (
            <>
              <CommandSeparator />
              <CommandGroup heading="노트">
                {matchedNotes.map((n) => (
                  <CommandItem
                    key={`note-${n.id}`}
                    value={`note-${n.id} ${n.content.slice(0, 60)}`}
                    onSelect={() => goto("/notes")}
                  >
                    <StickyNote className="w-4 h-4 mr-2 text-primary" />
                    <span className="flex-1 truncate text-xs">{n.content.slice(0, 80)}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </>
          )}

          {(matchedShortcuts.length > 0 || matchedMacros.length > 0) && (
            <>
              <CommandSeparator />
              <CommandGroup heading="단축어 · 매크로">
                {matchedShortcuts.map((s) => (
                  <CommandItem
                    key={`sc-${s.id}`}
                    value={`sc-${s.id} ${s.trigger} ${s.label ?? ""}`}
                    onSelect={() => goto("/shortcuts")}
                  >
                    <Zap className="w-4 h-4 mr-2 text-primary" />
                    <span className="flex-1 truncate text-xs">
                      <span className="text-amber-300 font-mono">{s.trigger}</span>
                      {s.label && <span className="text-muted-foreground ml-2">— {s.label}</span>}
                    </span>
                  </CommandItem>
                ))}
                {matchedMacros.map((m) => (
                  <CommandItem
                    key={`mc-${m.id}`}
                    value={`mc-${m.id} ${m.name}`}
                    onSelect={() => goto("/shortcuts")}
                  >
                    <Crosshair className="w-4 h-4 mr-2 text-primary" />
                    <span className="flex-1 truncate text-xs">{m.name}</span>
                    <span className="text-[10px] text-muted-foreground ml-2">매크로</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </>
          )}

          <CommandSeparator />

          <CommandGroup heading="자연어 해석 (AI)">
            <CommandItem value={`__ai__ ${query}`} onSelect={askAI} disabled={!query.trim() || resolving}>
              {resolving ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin text-amber-400" />
              ) : (
                <Sparkles className="w-4 h-4 mr-2 text-amber-400" />
              )}
              <span className="flex-1">
                {query.trim() ? `"${query}" 해석 요청` : "검색어를 입력 후 ⌘+Enter"}
              </span>
              <span className="text-[10px] text-muted-foreground ml-2">⌘+Enter</span>
            </CommandItem>
          </CommandGroup>

          {(aiResult || aiError) && (
            <>
              <CommandSeparator />
              <div className="p-3 space-y-2 text-xs">
                {aiError && (
                  <div className="text-red-400 border border-red-500/40 bg-red-500/5 p-2">{aiError}</div>
                )}
                {aiResult && <ResolveResult result={aiResult} onNavigate={goto} onClose={close} />}
              </div>
            </>
          )}
        </CommandList>
      </Command>
    </CommandDialog>
  );
}

function ResolveResult({
  result,
  onNavigate,
  onClose,
}: {
  result: QuickResolveResp;
  onNavigate: (path: string) => void;
  onClose: () => void;
}) {
  const a = result.action;
  const msg = result.message;

  const handleOpenUrl = (u: string) => {
    onClose();
    openExternal(u);
  };

  const safeUrls = (a?.urls ?? []).filter(isSafeHttpUrl);
  const droppedCount = (a?.urls?.length ?? 0) - safeUrls.length;
  const firstSafe = safeUrls[0];

  return (
    <div className="space-y-2">
      {msg && <div className="text-muted-foreground whitespace-pre-wrap">{msg}</div>}

      {a?.type === "open_url" && firstSafe && (
        <button
          onClick={() => handleOpenUrl(firstSafe)}
          className="w-full text-left px-2 py-1.5 border border-primary text-primary hover:bg-primary/10 font-mono text-[11px] truncate"
        >
          → 열기: {firstSafe}
        </button>
      )}

      {a?.type === "open_urls" && safeUrls.length > 0 && (
        <div className="space-y-1">
          <button
            onClick={() => {
              onClose();
              safeUrls.forEach((u) => openExternal(u));
            }}
            className="w-full text-left px-2 py-1.5 border border-primary text-primary hover:bg-primary/10 font-mono text-[11px]"
          >
            → 모두 열기 ({safeUrls.length}개)
          </button>
          <ul className="text-[10px] text-muted-foreground space-y-0.5 pl-2">
            {safeUrls.map((u, i) => (
              <li key={i} className="truncate">• {u}</li>
            ))}
          </ul>
        </div>
      )}

      {(a?.type === "open_url" || a?.type === "open_urls") && droppedCount > 0 && (
        <div className="text-[10px] text-amber-400/80">
          ⚠ 안전하지 않은 URL {droppedCount}개 차단됨
        </div>
      )}

      {a?.type === "search" && a.query && (
        <button
          onClick={() => handleOpenUrl(`https://www.google.com/search?q=${encodeURIComponent(a.query!)}`)}
          className="w-full text-left px-2 py-1.5 border border-primary text-primary hover:bg-primary/10 font-mono text-[11px]"
        >
          → Google 검색: {a.query}
        </button>
      )}

      {a?.type === "security_tool" && a.tool && (
        <button
          onClick={() => {
            const route = TOOL_ROUTE[a.tool!] ?? `/tools/${a.tool}`;
            const target = a.target ? `?input=${encodeURIComponent(a.target)}` : "";
            onNavigate(`${route}${target}`);
          }}
          className="w-full text-left px-2 py-1.5 border border-primary text-primary hover:bg-primary/10 font-mono text-[11px]"
        >
          → 보안 도구: {a.tool}
          {a.target ? ` (${a.target})` : ""}
        </button>
      )}

      {a?.type === "none" && !msg && (
        <div className="text-muted-foreground italic">실행 가능한 동작이 없습니다.</div>
      )}
    </div>
  );
}
