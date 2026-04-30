import { useEffect, useState } from "react";
import { Link } from "wouter";
import {
  Activity, Database, Zap, StickyNote, Shield, Crosshair,
  MessageSquare, Plus, Clock, Cpu, Wifi, Radio, AlertCircle, ArrowRight,
} from "lucide-react";
import { useListConversations, useListIocs, useGetPrefs } from "@workspace/api-client-react";
import { getTodayStats, getTopToolToday, USAGE_STATS_EVENT } from "@/lib/usage-stats";
import { PERSONAS } from "@/lib/personas";

const KST_TZ = "Asia/Seoul";

function todayKstKey(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: KST_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function isSameKstDay(iso: string, key: string): boolean {
  try {
    const d = new Date(iso);
    const k = new Intl.DateTimeFormat("en-CA", {
      timeZone: KST_TZ,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(d);
    return k === key;
  } catch {
    return false;
  }
}

const TYPE_LABEL: Record<string, string> = {
  ip: "IP",
  domain: "DOMAIN",
  url: "URL",
  hash: "HASH",
  email: "EMAIL",
};

export function Dashboard({ onCreateSession }: { onCreateSession?: () => void }) {
  const { data: conversations } = useListConversations();
  const { data: iocs } = useListIocs();
  const { data: prefs } = useGetPrefs();
  const [now, setNow] = useState(new Date());
  const [statsTick, setStatsTick] = useState(0);
  const [online, setOnline] = useState<boolean>(typeof navigator !== "undefined" ? navigator.onLine : true);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const onUpdate = () => setStatsTick((x) => x + 1);
    window.addEventListener(USAGE_STATS_EVENT, onUpdate);
    return () => window.removeEventListener(USAGE_STATS_EVENT, onUpdate);
  }, []);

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

  const today = todayKstKey();
  const todayConvos = (conversations ?? []).filter((c) => isSameKstDay(c.createdAt, today));
  const totalConvos = conversations?.length ?? 0;
  const todayIocs = (iocs ?? []).filter((i) => isSameKstDay(i.createdAt, today));
  const totalIocs = iocs?.length ?? 0;

  const stats = getTodayStats();
  void statsTick;
  const topTool = getTopToolToday();

  const persona = prefs ? PERSONAS[prefs.persona] : PERSONAS.jarvis;

  const kstTime = new Intl.DateTimeFormat("ko-KR", {
    timeZone: KST_TZ,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(now);

  const kstDate = new Intl.DateTimeFormat("ko-KR", {
    timeZone: KST_TZ,
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "long",
  }).format(now);

  const recentIocs = (iocs ?? []).slice().reverse().slice(0, 5);

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="max-w-6xl mx-auto space-y-5">
        {/* Header */}
        <div className="flex items-end justify-between flex-wrap gap-3 mb-2">
          <div>
            <div className="text-[10px] tracking-[0.3em] text-muted-foreground uppercase mb-1">▸ HAEAN OS · COMMAND CENTER · 海眼</div>
            <h2 className="text-2xl font-bold text-primary hud-glow-strong tracking-widest uppercase">
              메인 대시보드
            </h2>
            <p className="text-xs text-muted-foreground mt-1">{kstDate} · 오늘도 안전한 하루 되세요, OPERATOR</p>
          </div>
          <div className="text-right">
            <div className="text-3xl font-bold text-primary hud-glow font-mono-numeric">{kstTime}</div>
            <div className="text-[10px] tracking-widest text-muted-foreground uppercase">KST · ASIA/SEOUL</div>
          </div>
        </div>

        {/* Top stat strip */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <StatCard
            icon={<MessageSquare className="w-4 h-4" />}
            label="오늘 대화"
            value={todayConvos.length.toString()}
            sub={`총 ${totalConvos}건`}
            tone="primary"
          />
          <StatCard
            icon={<Zap className="w-4 h-4" />}
            label="도구 사용"
            value={stats.toolUses.toString()}
            sub={topTool ? `최다: ${topTool.name}` : "사용 기록 없음"}
            tone="secondary"
          />
          <StatCard
            icon={<Database className="w-4 h-4" />}
            label="등록 IOC"
            value={totalIocs.toString()}
            sub={`오늘 +${todayIocs.length}`}
            tone="green"
          />
          <StatCard
            icon={<Activity className="w-4 h-4" />}
            label="페르소나"
            value={persona.name}
            sub={`호출어: ${prefs?.wakeWord || "세이지"}`}
            tone="primary"
            valueClassName={persona.color}
          />
        </div>

        {/* Main grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* System status */}
          <Panel title="◆ 시스템 상태 / SYSTEM" className="lg:col-span-1">
            <div className="space-y-3 p-3">
              <SystemRow icon={<Cpu className="w-3.5 h-3.5" />} label="AI 코어" value="ONLINE" ok />
              <SystemRow
                icon={<Wifi className="w-3.5 h-3.5" />}
                label="네트워크"
                value={online ? "CONNECTED" : "OFFLINE"}
                ok={online}
              />
              <SystemRow
                icon={<Radio className="w-3.5 h-3.5" />}
                label="음성 인식"
                value={prefs?.wakeListenEnabled ? "ACTIVE" : "STANDBY"}
                ok={!!prefs?.wakeListenEnabled}
              />
              <SystemRow
                icon={<Database className="w-3.5 h-3.5" />}
                label="데이터베이스"
                value="HEALTHY"
                ok
              />
              <div className="pt-2 mt-2 border-t border-border/50 text-[10px] text-muted-foreground/70 leading-relaxed font-mono">
                <div className="flex justify-between"><span>UPTIME</span><span className="text-primary/70">SESSION</span></div>
                <div className="flex justify-between"><span>VERSION</span><span className="text-primary/70">v1.0</span></div>
                <div className="flex justify-between"><span>LOCALE</span><span className="text-primary/70">ko_KR.UTF-8</span></div>
              </div>
            </div>
          </Panel>

          {/* Recent IOCs */}
          <Panel title="◆ 최근 IOC / RECENT INDICATORS" className="lg:col-span-2">
            {recentIocs.length === 0 ? (
              <div className="p-6 text-center space-y-2">
                <AlertCircle className="w-8 h-8 mx-auto text-muted-foreground/40" />
                <div className="text-xs text-muted-foreground">등록된 침해지표가 없습니다</div>
                <Link
                  href="/ioc"
                  className="inline-flex items-center gap-1 text-[10px] tracking-widest uppercase text-primary hover:hud-glow"
                >
                  IOC 등록하러 가기 <ArrowRight className="w-3 h-3" />
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-border/50">
                {recentIocs.map((ioc) => (
                  <div key={ioc.id} className="px-3 py-2 flex items-center gap-2 text-xs hover:bg-primary/5 transition-colors">
                    <span className="px-1.5 py-0.5 bg-primary/10 border border-primary/30 text-primary text-[9px] font-bold tracking-widest font-mono">
                      {TYPE_LABEL[ioc.type] || ioc.type.toUpperCase()}
                    </span>
                    <span className="font-mono text-foreground truncate flex-1">{ioc.value}</span>
                    {ioc.tags && ioc.tags.length > 0 && (
                      <span className="text-[9px] text-secondary/70 tracking-widest hidden md:inline">
                        {ioc.tags.slice(0, 2).join(" · ")}
                      </span>
                    )}
                    <span className="text-[9px] text-muted-foreground/60 tracking-widest hidden lg:inline whitespace-nowrap">
                      {new Date(ioc.createdAt).toLocaleString("ko-KR", { timeZone: KST_TZ, month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </div>
                ))}
                <div className="px-3 py-2 text-right">
                  <Link href="/ioc" className="inline-flex items-center gap-1 text-[10px] tracking-widest uppercase text-primary/80 hover:hud-glow">
                    전체 보기 <ArrowRight className="w-3 h-3" />
                  </Link>
                </div>
              </div>
            )}
          </Panel>
        </div>

        {/* Quick actions */}
        <Panel title="◆ 빠른 액션 / QUICK ACTIONS">
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2 p-3">
            {onCreateSession && (
              <ActionButton
                onClick={onCreateSession}
                icon={<Plus className="w-4 h-4" />}
                label="새 세션"
                hint="Ctrl+N"
                primary
              />
            )}
            <ActionLink href="/tools" icon={<Shield className="w-4 h-4" />} label="보안 도구" hint="해시·DNS·IP" />
            <ActionLink href="/lab" icon={<Crosshair className="w-4 h-4" />} label="Pentest Lab" hint="실습 빌더" />
            <ActionLink href="/ioc" icon={<Database className="w-4 h-4" />} label="IOC 등록" hint="침해지표" />
            <ActionLink href="/notes" icon={<StickyNote className="w-4 h-4" />} label="메모" hint="템플릿" />
            <ActionLink href="/shortcuts" icon={<Zap className="w-4 h-4" />} label="단축어" hint="자동화" />
          </div>
        </Panel>

        {/* Footer hint */}
        <div className="flex items-center justify-center gap-4 text-[10px] tracking-widest uppercase text-muted-foreground/50 font-mono pt-2">
          <span><kbd className="text-primary/60">Ctrl+K</kbd> 커맨드바</span>
          <span className="text-border">│</span>
          <span><kbd className="text-primary/60">Ctrl+M</kbd> 마이크</span>
          <span className="text-border">│</span>
          <span><kbd className="text-primary/60">Ctrl+N</kbd> 새 세션</span>
          <span className="text-border">│</span>
          <span><kbd className="text-primary/60">Space</kbd> PTT</span>
        </div>
      </div>
    </div>
  );
}

function StatCard({
  icon, label, value, sub, tone, valueClassName,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub: string;
  tone: "primary" | "secondary" | "green";
  valueClassName?: string;
}) {
  const toneClass =
    tone === "secondary" ? "text-secondary border-secondary/30 bg-secondary/5" :
    tone === "green" ? "text-emerald-400 border-emerald-400/30 bg-emerald-400/5" :
    "text-primary border-primary/30 bg-primary/5";
  return (
    <div className={`relative p-3 border ${toneClass} hud-interactive`}>
      <div className="flex items-center gap-2 text-[10px] tracking-widest uppercase opacity-80">
        {icon}
        <span>{label}</span>
      </div>
      <div className={`text-2xl font-bold mt-1 hud-glow font-mono-numeric truncate ${valueClassName ?? ""}`}>
        {value}
      </div>
      <div className="text-[10px] text-muted-foreground/70 mt-0.5 truncate">{sub}</div>
    </div>
  );
}

function Panel({ title, children, className }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={`hud-panel ${className ?? ""}`}>
      <div className="hud-section-header">{title}</div>
      <div>{children}</div>
    </div>
  );
}

function SystemRow({ icon, label, value, ok }: { icon: React.ReactNode; label: string; value: string; ok: boolean }) {
  return (
    <div className="flex items-center justify-between text-xs">
      <div className="flex items-center gap-2 text-muted-foreground">
        {icon}
        <span>{label}</span>
      </div>
      <span className={`flex items-center gap-1.5 font-bold tracking-widest text-[10px] ${ok ? "text-primary" : "text-destructive"}`}>
        <span className={`status-dot ${ok ? "text-primary" : "text-destructive"}`} />
        {value}
      </span>
    </div>
  );
}

function ActionButton({
  onClick, icon, label, hint, primary,
}: {
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  hint?: string;
  primary?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex flex-col items-start gap-1 p-3 border hud-interactive text-left ${
        primary ? "bg-primary/15 border-primary/50 text-primary" : "bg-muted/10 border-border text-foreground hover:text-primary"
      }`}
    >
      <div className="flex items-center gap-2">
        {icon}
        <span className="text-xs font-bold tracking-wide">{label}</span>
      </div>
      {hint && <span className="text-[9px] text-muted-foreground/70 tracking-widest uppercase">{hint}</span>}
    </button>
  );
}

function ActionLink({
  href, icon, label, hint,
}: {
  href: string;
  icon: React.ReactNode;
  label: string;
  hint?: string;
}) {
  return (
    <Link
      href={href}
      className="flex flex-col items-start gap-1 p-3 border bg-muted/10 border-border text-foreground hover:text-primary hud-interactive text-left"
    >
      <div className="flex items-center gap-2">
        {icon}
        <span className="text-xs font-bold tracking-wide">{label}</span>
      </div>
      {hint && <span className="text-[9px] text-muted-foreground/70 tracking-widest uppercase">{hint}</span>}
    </Link>
  );
}
