import { Link, useLocation } from "wouter";
import { Terminal, Shield, Zap, Settings, Activity, Mic, MicOff, Volume2, VolumeX, StickyNote, Database, Crosshair } from "lucide-react";
import { useGetPrefs } from "@workspace/api-client-react";
import { PERSONAS } from "@/lib/personas";
import { CommandBar } from "./command-bar";
import { useWakeWord } from "@/lib/wake-word";
import { useEffect, useRef, useCallback } from "react";
import { useToast } from "@/hooks/use-toast";
import { useHotkeys } from "@/lib/hotkeys";

export function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const { data: prefs } = useGetPrefs();
  const { toast } = useToast();
  const cmdBarRef = useRef<HTMLInputElement>(null);

  const wakeWord = prefs?.wakeWord || "자비스";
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

  const handleFocusCommandBar = useCallback(() => {
    const input = document.querySelector<HTMLInputElement>("[data-cmdbar]");
    input?.focus();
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

  useHotkeys({
    onFocusCommandBar: handleFocusCommandBar,
    onToggleMic: handleToggleMic,
    onNewSession: handleNewSession,
    onPttStart: handlePttStart,
    onPttEnd: handlePttEnd,
  });

  return (
    <div className="flex h-screen w-full bg-background text-foreground overflow-hidden font-mono-numeric hud-border">
      
      {/* Sidebar */}
      <aside className="w-64 border-r border-border flex flex-col bg-background/80 backdrop-blur-sm z-10">
        <div className="h-16 flex items-center px-4 border-b border-border hud-glow">
          <Terminal className="w-6 h-6 mr-2 text-primary" />
          <h1 className="text-xl font-bold tracking-widest text-primary uppercase">ZEZE1 OS</h1>
        </div>
        
        <nav className="flex-1 py-4 overflow-y-auto flex flex-col gap-1 px-2">
          <NavItem href="/" icon={<Activity className="w-5 h-5" />} label="메인 콘솔 (대화)" active={location === "/"} />
          <NavItem href="/tools" icon={<Shield className="w-5 h-5" />} label="보안 도구" active={location.startsWith("/tools")} />
          <NavItem href="/lab" icon={<Crosshair className="w-5 h-5" />} label="실습 / Pentest Lab" active={location.startsWith("/lab")} />
          <NavItem href="/ioc" icon={<Database className="w-5 h-5" />} label="IOC 관리" active={location.startsWith("/ioc")} />
          <NavItem href="/shortcuts" icon={<Zap className="w-5 h-5" />} label="단축어 & 매크로" active={location.startsWith("/shortcuts")} />
          <NavItem href="/notes" icon={<StickyNote className="w-5 h-5" />} label="메모 & 템플릿" active={location.startsWith("/notes")} />
        </nav>

        <div className="p-4 border-t border-border flex flex-col gap-3">
          {/* Status Indicators */}
          <div className="flex flex-col gap-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">페르소나</span>
              <span className={`font-bold ${persona.color} hud-glow`}>{persona.name}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">호출어</span>
              <span className="text-primary">{wakeWord}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">음성 합성</span>
              {prefs?.ttsEnabled ? <Volume2 className="w-4 h-4 text-primary" /> : <VolumeX className="w-4 h-4 text-muted-foreground" />}
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">마이크</span>
              {prefs?.wakeListenEnabled ? (
                isListening ? <Mic className="w-4 h-4 text-primary animate-pulse" /> : <Mic className="w-4 h-4 text-amber-500" />
              ) : (
                <MicOff className="w-4 h-4 text-muted-foreground" />
              )}
            </div>
            {isListening && transcript && (
              <div className="mt-1 p-2 bg-muted/50 rounded text-[10px] text-muted-foreground truncate border border-border">
                {transcript}
              </div>
            )}
          </div>

          {/* Hotkey hints */}
          <div className="text-[9px] text-muted-foreground/40 space-y-0.5">
            <div>Ctrl+K 커맨드바 &nbsp;|&nbsp; Ctrl+M 마이크</div>
            <div>Ctrl+N 새 세션 &nbsp;|&nbsp; Space PTT</div>
          </div>

          <Link href="/settings" className="flex items-center justify-center gap-2 p-2 rounded bg-muted/30 hover:bg-muted/50 border border-border text-sm transition-colors text-muted-foreground hover:text-primary">
            <Settings className="w-4 h-4" />
            환경설정
          </Link>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col relative z-0">
        <div className="hud-scanline" />
        <div className="p-4 border-b border-border flex items-center justify-center bg-background/80 backdrop-blur-sm z-20">
           <CommandBar ref={cmdBarRef} />
        </div>
        <div className="flex-1 overflow-hidden relative">
           {children}
        </div>
      </main>
    </div>
  );
}

function NavItem({ href, icon, label, active }: { href: string; icon: React.ReactNode; label: string; active: boolean }) {
  return (
    <Link href={href} className={`flex items-center gap-3 px-3 py-2 rounded transition-all duration-200 border ${
      active 
      ? "bg-primary/10 border-primary/30 text-primary hud-glow" 
      : "bg-transparent border-transparent text-muted-foreground hover:bg-white/5 hover:text-foreground"
    }`}>
      {icon}
      <span className="font-medium tracking-wide text-sm">{label}</span>
    </Link>
  );
}
