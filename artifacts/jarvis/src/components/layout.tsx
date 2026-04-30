import { Link, useLocation } from "wouter";
import {
  Terminal, Shield, Zap, Settings, Activity, Mic, MicOff, Volume2, VolumeX,
  StickyNote, Database, Crosshair, Cpu, Wifi, Radio, Clock, Newspaper, Bell, CalendarDays,
  LogOut, Menu,
} from "lucide-react";
import { CheatsheetModal } from "./cheatsheet-modal";
import { useGetPrefs } from "@workspace/api-client-react";
import { PERSONAS } from "@/lib/personas";
import { CommandBar } from "./command-bar";
import { CommandPalette } from "./command-palette";
import { Sheet, SheetContent, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { useWakeWord } from "@/lib/wake-word";
import { useEffect, useRef, useCallback, useState } from "react";
import { useToast } from "@/hooks/use-toast";
import { useHotkeys } from "@/lib/hotkeys";
import { logoutOperator } from "@/lib/auth";
import nisEmblem from "@/assets/nis-emblem.png";

export function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const { data: prefs } = useGetPrefs();
  const { toast } = useToast();
  const cmdBarRef = useRef<HTMLInputElement>(null);
  const [now, setNow] = useState<Date>(new Date());
  const [online, setOnline] = useState<boolean>(typeof navigator !== "undefined" ? navigator.onLine : true);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // Auto-close mobile drawer on route change
  useEffect(() => { setMobileSidebarOpen(false); }, [location]);

  const wakeWord = prefs?.wakeWord || "세이지";
  const persona = prefs ? PERSONAS[prefs.persona] : PERSONAS.jarvis;

  const { isListening, transcript, startListening, stopListening, error } = useWakeWord(
    wakeWord,
    (cmd) => {
      const event = new CustomEvent("wake-word-command", { detail: { command: cmd } });
      window.dispatchEvent(event);
    },
    prefs?.micDeviceId,
  );

  useEffect(() => {
    if (prefs?.wakeListenEnabled) {
      startListening();
    } else {
      stopListening();
    }
  }, [prefs?.wakeListenEnabled, startListening, stopListening]);

  useEffect(() => {
    const handlePermission = () => {
      if (prefs?.wakeListenEnabled) {
        startListening();
      }
    };
    window.addEventListener("mic-permission-granted", handlePermission);
    return () => window.removeEventListener("mic-permission-granted", handlePermission);
  }, [prefs?.wakeListenEnabled, startListening]);

  useEffect(() => {
    if (error && !error.includes("권한")) {
      toast({ title: "음성 인식 오류", description: error, variant: "destructive" });
    }
  }, [error, toast]);

  // Live system clock (KST display)
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  // Online/offline tracking
  useEffect(() => {
    const goOn = () => setOnline(true);
    const goOff = () => setOnline(false);
    window.addEventListener("online", goOn);
    window.addEventListener("offline", goOff);
    return () => {
      window.removeEventListener("online", goOn);
      window.removeEventListener("offline", goOff);
    };
  }, []);

  const handleFocusCommandBar = useCallback(() => {
    setPaletteOpen(true);
  }, []);

  const handleToggleMic = useCallback(() => {
    window.dispatchEvent(new Event("hotkey-mic-toggle"));
  }, []);

  const handleNewSession = useCallback(() => {
    window.dispatchEvent(new Event("hotkey-new-session"));
  }, []);

  const handlePttStart = useCallback(() => {
    window.dispatchEvent(new Event("ptt-start"));
  }, []);

  const handlePttEnd = useCallback(() => {
    window.dispatchEvent(new Event("ptt-end"));
  }, []);

  const handleShowHelp = useCallback(() => {
    setHelpOpen(true);
  }, []);

  useHotkeys({
    onFocusCommandBar: handleFocusCommandBar,
    onToggleMic: handleToggleMic,
    onNewSession: handleNewSession,
    onPttStart: handlePttStart,
    onPttEnd: handlePttEnd,
    onShowHelp: handleShowHelp,
  });

  const kst = new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(now);
  const kstDate = new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
  }).format(now);

  // System status indicator state
  const sysStatus = !online
    ? { label: "OFFLINE", color: "text-destructive", dotClass: "text-destructive" }
    : isListening
      ? { label: "LISTENING", color: "text-primary", dotClass: "text-primary" }
      : prefs?.wakeListenEnabled
        ? { label: "READY", color: "text-secondary", dotClass: "text-secondary" }
        : { label: "STANDBY", color: "text-muted-foreground", dotClass: "text-muted-foreground" };

  const sidebarContent = (
    <div className="w-full h-full flex flex-col bg-sidebar/95 backdrop-blur-md">
      {/* NIS emblem + agency identity */}
      <div className="px-3 pt-2 pb-1.5 border-b border-border/60 bg-primary/[0.04] flex items-center gap-2.5">
          <img
            src={nisEmblem}
            alt="국가정보원 휘장"
            className="h-8 w-auto opacity-90 flex-shrink-0"
            style={{ filter: "drop-shadow(0 0 4px rgba(201,169,110,0.35))" }}
          />
          <div className="min-w-0 leading-tight">
            <div className="text-[8.5px] tracking-[0.28em] text-primary/80 font-bold uppercase truncate">
              국가정보원
            </div>
            <div className="text-[7px] tracking-[0.3em] text-muted-foreground/70 uppercase truncate mt-0.5">
              National Intelligence Service
            </div>
          </div>
        </div>

        {/* Logo + system status */}
        <div className="h-16 flex items-center justify-between px-4 border-b border-border relative">
          <div className="flex items-center gap-2">
            <div className="relative">
              <Terminal className="w-6 h-6 text-primary hud-glow-strong" />
              <span className="absolute -top-0.5 -right-0.5 status-dot text-primary" style={{ width: 6, height: 6 }} />
            </div>
            <h1 className="text-lg font-bold tracking-[0.2em] text-primary hud-glow-strong uppercase">HAEAN<span className="text-secondary">::</span>OS</h1>
          </div>
          <div className="text-[8px] tracking-[0.25em] text-muted-foreground/70 leading-none">
            海眼<br/><span className="text-[7px] text-muted-foreground/50">v1.7</span>
          </div>
        </div>

        {/* System status panel */}
        <div className="px-3 py-3 border-b border-border space-y-2">
          <div className="flex items-center justify-between text-[10px] tracking-widest uppercase">
            <span className="text-muted-foreground">SYSTEM</span>
            <span className={`flex items-center gap-1.5 ${sysStatus.color} font-bold`}>
              <span className={`status-dot ${sysStatus.dotClass}`} />
              {sysStatus.label}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-1.5 text-[9px]">
            <StatusPill icon={<Cpu className="w-2.5 h-2.5" />} label="AI" ok />
            <StatusPill icon={<Wifi className="w-2.5 h-2.5" />} label="NET" ok={online} />
            <StatusPill icon={<Radio className="w-2.5 h-2.5" />} label="MIC" ok={!!prefs?.wakeListenEnabled && isListening} />
          </div>
        </div>

        <nav className="flex-1 py-3 overflow-y-auto flex flex-col gap-3 px-2">
          <NavGroup label="MAIN">
            <NavItem href="/" icon={<Activity className="w-4 h-4" />} label="메인 콘솔" sub="대화" active={location === "/"} />
          </NavGroup>

          <NavGroup label="SECURITY">
            <NavItem href="/tools" icon={<Shield className="w-4 h-4" />} label="보안 도구" sub="해시·DNS·IP" active={location.startsWith("/tools")} />
            <NavItem href="/lab" icon={<Crosshair className="w-4 h-4" />} label="Pentest Lab" sub="실습 빌더" active={location.startsWith("/lab")} />
            <NavItem href="/ioc" icon={<Database className="w-4 h-4" />} label="IOC 관리" sub="침해지표" active={location.startsWith("/ioc")} />
          </NavGroup>

          <NavGroup label="INTEL">
            <NavItem href="/news" icon={<Newspaper className="w-4 h-4" />} label="보안 뉴스" sub="RSS·CVE" active={location.startsWith("/news")} />
            <NavItem href="/watchlist" icon={<Bell className="w-4 h-4" />} label="워치리스트" sub="키워드·알림" active={location.startsWith("/watchlist")} />
          </NavGroup>

          <NavGroup label="WORKSPACE">
            <NavItem href="/calendar" icon={<CalendarDays className="w-4 h-4" />} label="캘린더" sub="일정·예약" active={location.startsWith("/calendar")} />
            <NavItem href="/shortcuts" icon={<Zap className="w-4 h-4" />} label="단축어 매크로" sub="자동화" active={location.startsWith("/shortcuts")} />
            <NavItem href="/notes" icon={<StickyNote className="w-4 h-4" />} label="메모 템플릿" sub="스니펫" active={location.startsWith("/notes")} />
          </NavGroup>
        </nav>

        <div className="p-3 border-t border-border flex flex-col gap-2.5">
          {/* Persona / wake word */}
          <div className="space-y-1.5 text-xs">
            <Row label="PERSONA" value={<span className={`font-bold ${persona.color} hud-glow`}>{persona.name}</span>} />
            <Row label="WAKE" value={<span className="text-primary tracking-widest">{wakeWord}</span>} />
            <Row
              label="TTS"
              value={prefs?.ttsEnabled
                ? <Volume2 className="w-3.5 h-3.5 text-primary" />
                : <VolumeX className="w-3.5 h-3.5 text-muted-foreground" />}
            />
            <Row
              label="MIC"
              value={prefs?.wakeListenEnabled
                ? (isListening
                    ? <Mic className="w-3.5 h-3.5 text-primary animate-pulse" />
                    : <Mic className="w-3.5 h-3.5 text-secondary" />)
                : <MicOff className="w-3.5 h-3.5 text-muted-foreground" />}
            />
          </div>

          {isListening && transcript && (
            <div className="p-1.5 bg-primary/5 border border-primary/20 text-[10px] text-primary/80 truncate">
              <span className="text-muted-foreground/60 mr-1">▸</span>{transcript}
            </div>
          )}

          {/* Hotkey hints */}
          <div className="text-[9px] text-muted-foreground/50 space-y-0.5 pt-1 border-t border-border/50">
            <div className="flex justify-between"><span>커맨드 팔레트</span><kbd className="text-primary/60">Ctrl+K</kbd></div>
            <div className="flex justify-between"><span>마이크</span><kbd className="text-primary/60">Ctrl+M</kbd></div>
            <div className="flex justify-between"><span>새 세션</span><kbd className="text-primary/60">Ctrl+N</kbd></div>
            <div className="flex justify-between"><span>PTT</span><kbd className="text-primary/60">Space</kbd></div>
            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              className="w-full flex justify-between hover:text-primary/80 transition-colors"
            >
              <span>전체 단축키</span><kbd className="text-primary/60">?</kbd>
            </button>
          </div>

          <div className="flex gap-2">
            <Link
              href="/settings"
              className={`flex-1 flex items-center justify-center gap-2 p-2 border text-xs transition-all hud-interactive ${
                location.startsWith("/settings")
                  ? "bg-primary/15 border-primary/40 text-primary hud-glow"
                  : "bg-muted/20 border-border text-muted-foreground hover:text-primary"
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
              <span className="tracking-widest">환경설정</span>
            </Link>
            <button
              type="button"
              onClick={async () => {
                await logoutOperator();
                window.dispatchEvent(new Event("haean:logged-out"));
              }}
              title="로그아웃"
              aria-label="로그아웃"
              className="flex items-center justify-center gap-1.5 px-2.5 py-2 border border-border bg-muted/20 text-muted-foreground hover:text-destructive hover:border-destructive/40 transition-all hud-interactive text-xs"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
    </div>
  );

  return (
    <div className="flex h-screen w-full bg-background text-foreground overflow-hidden font-mono-numeric crt-flicker">

      {/* Desktop sidebar (md+) */}
      <aside className="hidden md:flex w-64 border-r border-border flex-col bg-sidebar/85 backdrop-blur-md z-10 relative">
        {sidebarContent}
      </aside>

      {/* Mobile drawer sidebar (<md) */}
      <Sheet open={mobileSidebarOpen} onOpenChange={setMobileSidebarOpen}>
        <SheetContent side="left" className="w-72 max-w-[80vw] p-0 border-r border-border bg-sidebar md:hidden">
          <SheetTitle className="sr-only">HAEAN OS 메뉴</SheetTitle>
          <SheetDescription className="sr-only">주요 화면 탐색 메뉴</SheetDescription>
          {sidebarContent}
        </SheetContent>
      </Sheet>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col relative z-0 min-w-0">
        <div className="hud-scanline" />

        {/* Classification banner — page-level security marker (with clock pinned top-right) */}
        <div className="h-6 px-3 sm:px-4 flex items-center justify-between text-[9px] tracking-[0.3em] uppercase border-b border-primary/25 bg-primary/[0.06] text-primary/85 font-bold z-20 relative whitespace-nowrap overflow-hidden">
          <span className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <span className="text-secondary">//</span>
            <span className="truncate">비공개</span>
            <span className="hidden sm:inline text-muted-foreground/60">·</span>
            <span className="hidden sm:inline">FOR INTERNAL USE</span>
            <span className="hidden sm:inline text-secondary">//</span>
          </span>
          {/* Clock — pinned top-right */}
          <span className="flex items-center gap-1.5 text-primary hud-glow font-bold tabular-nums">
            <Clock className="w-2.5 h-2.5" />
            <span>{kst}</span>
            <span className="hidden sm:inline text-muted-foreground/60 font-normal">KST</span>
            <span className="hidden md:inline text-muted-foreground/40">·</span>
            <span className="hidden md:inline text-muted-foreground/70 font-normal normal-case tracking-wider">{kstDate}</span>
          </span>
        </div>

        {/* Top bar — command bar (+ mobile hamburger) */}
        <div className="h-14 sm:h-16 px-3 sm:px-4 border-b border-border flex items-center gap-2 sm:gap-3 bg-background/85 backdrop-blur-md z-20 relative">
          {/* Mobile menu button */}
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(true)}
            aria-label="메뉴 열기"
            className="md:hidden flex items-center justify-center w-9 h-9 border border-border bg-muted/20 text-muted-foreground hover:text-primary hover:border-primary/40 transition-all hud-interactive flex-shrink-0"
          >
            <Menu className="w-4 h-4" />
          </button>
          {/* Command bar — centered in main area on desktop, full-width on mobile */}
          <div className="flex-1 min-w-0 flex justify-center">
            <div className="w-full max-w-2xl">
              <CommandBar ref={cmdBarRef} />
            </div>
          </div>
          {/* Mobile spacer to balance hamburger button so the bar is visually centered */}
          <div className="md:hidden w-9 h-9 flex-shrink-0" aria-hidden="true" />
        </div>

        <div className="flex-1 overflow-hidden relative">
          {children}
        </div>
      </main>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
      <CheatsheetModal open={helpOpen} onOpenChange={setHelpOpen} />
    </div>
  );
}

function StatusPill({ icon, label, ok }: { icon: React.ReactNode; label: string; ok: boolean }) {
  return (
    <div
      className={`flex items-center justify-center gap-1 px-1 py-1 border tracking-widest font-bold ${
        ok
          ? "bg-primary/10 border-primary/40 text-primary"
          : "bg-muted/10 border-border text-muted-foreground/60"
      }`}
    >
      {icon}
      {label}
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-[10px] tracking-widest uppercase text-muted-foreground">{label}</span>
      <div className="flex items-center">{value}</div>
    </div>
  );
}

function NavGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <div className="px-2 py-1 text-[9px] tracking-[0.2em] text-muted-foreground/60 font-bold uppercase">
        ── {label} ──
      </div>
      {children}
    </div>
  );
}

function NavItem({ href, icon, label, sub, active }: { href: string; icon: React.ReactNode; label: string; sub?: string; active: boolean }) {
  return (
    <Link
      href={href}
      className={`group flex items-center gap-2.5 px-2.5 py-2 border-l-2 transition-all duration-200 ${
        active
          ? "bg-primary/10 border-primary text-primary hud-glow"
          : "border-transparent text-muted-foreground hover:bg-primary/5 hover:border-primary/30 hover:text-foreground"
      }`}
    >
      <div className={`flex-shrink-0 ${active ? "text-primary" : "text-muted-foreground group-hover:text-primary/80"}`}>
        {icon}
      </div>
      <div className="flex-1 min-w-0 leading-tight">
        <div className="text-xs font-medium tracking-wide truncate">{label}</div>
        {sub && <div className="text-[9px] tracking-widest uppercase opacity-60 truncate">{sub}</div>}
      </div>
      {active && <span className="text-primary text-xs hud-glow">▸</span>}
    </Link>
  );
}
