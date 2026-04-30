import { useState } from "react";
import { useListNewsFeeds, useListNewsItems, useListRecentCves } from "@workspace/api-client-react";
import { Newspaper, Globe2, ShieldAlert, ExternalLink, Clock, RefreshCw, Flame, Filter } from "lucide-react";
import { RadarLoader } from "@/components/ui/radar-loader";
import { ResponsiveSidePanel } from "@/components/responsive-side-panel";

type Tab = { kind: "feed"; id: string } | { kind: "cve" };

const SEVERITY_TONE: Record<string, string> = {
  CRITICAL: "text-red-400 border-red-500/50 bg-red-500/10",
  HIGH: "text-orange-400 border-orange-500/50 bg-orange-500/10",
  MEDIUM: "text-amber-400 border-amber-500/50 bg-amber-500/10",
  LOW: "text-emerald-400 border-emerald-500/50 bg-emerald-500/10",
  NONE: "text-muted-foreground border-border bg-muted/10",
};

const CAT_LABEL: Record<string, string> = {
  kr: "국내",
  global: "글로벌",
  advisory: "공식 권고",
};

function fmtRelative(iso: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  const diff = Date.now() - d.getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "방금";
  if (mins < 60) return `${mins}분 전`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}시간 전`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}일 전`;
  return d.toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul" });
}

export default function NewsPage() {
  const { data: feeds, isLoading: feedsLoading } = useListNewsFeeds();
  const [tab, setTab] = useState<Tab>({ kind: "cve" });
  const [severity, setSeverity] = useState<"all" | "critical" | "high" | "medium" | "low">("critical");

  return (
    <div className="flex h-full w-full">
      <ResponsiveSidePanel
        desktopWidth="w-56"
        toggleLabel="소스"
        toggleIcon={<Filter className="w-3.5 h-3.5" />}
        drawerTitle="뉴스 소스"
        drawerDescription="CVE 모니터와 보안 뉴스 소스 카테고리"
      >
        {(closeMobile) => (
          <div className="flex flex-col p-2">
            <div className="text-[9px] font-bold text-muted-foreground/50 uppercase px-3 py-2 tracking-widest">CVE 모니터</div>
            <SourceItem
              icon={<ShieldAlert className="w-4 h-4" />}
              label="최근 CVE"
              sub="GitHub Advisories"
              active={tab.kind === "cve"}
              onClick={() => { setTab({ kind: "cve" }); closeMobile(); }}
            />

            <div className="text-[9px] font-bold text-muted-foreground/50 uppercase px-3 py-2 mt-2 tracking-widest">국내 보안</div>
            {feedsLoading && <div className="px-3 py-2 text-xs text-muted-foreground">로드 중...</div>}
            {feeds?.filter((f) => f.category === "kr").map((f) => (
              <SourceItem
                key={f.id}
                icon={<Newspaper className="w-4 h-4" />}
                label={f.name}
                sub={f.desc}
                active={tab.kind === "feed" && tab.id === f.id}
                onClick={() => { setTab({ kind: "feed", id: f.id }); closeMobile(); }}
              />
            ))}

            <div className="text-[9px] font-bold text-muted-foreground/50 uppercase px-3 py-2 mt-2 tracking-widest">글로벌</div>
            {feeds?.filter((f) => f.category === "global").map((f) => (
              <SourceItem
                key={f.id}
                icon={<Globe2 className="w-4 h-4" />}
                label={f.name}
                sub={f.desc}
                active={tab.kind === "feed" && tab.id === f.id}
                onClick={() => { setTab({ kind: "feed", id: f.id }); closeMobile(); }}
              />
            ))}

            <div className="text-[9px] font-bold text-muted-foreground/50 uppercase px-3 py-2 mt-2 tracking-widest">공식 권고</div>
            {feeds?.filter((f) => f.category === "advisory").map((f) => (
              <SourceItem
                key={f.id}
                icon={<ShieldAlert className="w-4 h-4" />}
                label={f.name}
                sub={f.desc}
                active={tab.kind === "feed" && tab.id === f.id}
                onClick={() => { setTab({ kind: "feed", id: f.id }); closeMobile(); }}
              />
            ))}
          </div>
        )}
      </ResponsiveSidePanel>

      {/* Main content */}
      <div className="flex-1 p-4 md:p-6 pt-12 md:pt-6 overflow-y-auto min-w-0">
        <div className="max-w-4xl mx-auto">
          {tab.kind === "cve" ? (
            <CvePane severity={severity} setSeverity={setSeverity} />
          ) : (
            <FeedPane sourceId={tab.id} feeds={feeds} />
          )}
        </div>
      </div>
    </div>
  );
}

function SourceItem({ icon, label, sub, active, onClick }: { icon: React.ReactNode; label: string; sub?: string; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-3 px-3 py-2 rounded text-sm text-left transition-colors border ${
        active ? "bg-primary/10 border-primary/30 text-primary hud-glow" : "border-transparent text-muted-foreground hover:bg-white/5 hover:text-foreground"
      }`}
    >
      <div className="flex-shrink-0">{icon}</div>
      <div className="min-w-0">
        <div className="font-medium truncate">{label}</div>
        {sub && <div className="text-[10px] text-muted-foreground/60 truncate">{sub}</div>}
      </div>
    </button>
  );
}

function CvePane({ severity, setSeverity }: { severity: "all" | "critical" | "high" | "medium" | "low"; setSeverity: (s: "all" | "critical" | "high" | "medium" | "low") => void }) {
  const { data, isLoading, isError, error, refetch, isFetching } = useListRecentCves({ severity, limit: 30 });

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-xl font-bold text-primary uppercase hud-glow">최근 CVE 모니터 / RECENT CVE</h2>
          <p className="text-xs text-muted-foreground mt-1">GitHub Advisories — 검토 완료된 보안 공지</p>
        </div>
        <button
          onClick={() => refetch()}
          disabled={isFetching}
          className="flex items-center gap-1 text-xs px-3 py-1 border border-primary/40 text-primary hover:bg-primary/15 transition-colors disabled:opacity-40"
        >
          <RefreshCw className={`w-3 h-3 ${isFetching ? "animate-spin" : ""}`} />
          새로고침
        </button>
      </div>

      <div className="flex gap-1 flex-wrap">
        {(["critical", "high", "medium", "low", "all"] as const).map((s) => (
          <button
            key={s}
            onClick={() => setSeverity(s)}
            className={`px-3 py-1 text-[10px] tracking-widest uppercase border transition-colors ${
              severity === s ? "border-primary bg-primary/15 text-primary" : "border-border text-muted-foreground hover:text-primary"
            }`}
          >
            {s === "critical" ? "🔥 CRITICAL" : s === "all" ? "전체" : s.toUpperCase()}
          </button>
        ))}
      </div>

      {isLoading && <div className="py-20 flex justify-center"><RadarLoader /></div>}
      {isError && (
        <div className="p-4 border border-destructive bg-destructive/10 text-destructive text-sm">
          CVE 데이터를 불러올 수 없습니다. {(error as any)?.message ?? ""}
        </div>
      )}
      {data && data.length === 0 && (
        <div className="p-8 border border-border bg-black/30 text-center text-sm text-muted-foreground">
          해당 심각도의 최근 CVE가 없습니다.
        </div>
      )}

      <div className="space-y-2">
        {data?.map((cve) => (
          <div key={cve.id} className="hud-panel">
            <div className="p-3">
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`px-2 py-0.5 text-[10px] tracking-widest uppercase border ${SEVERITY_TONE[cve.severity] ?? SEVERITY_TONE.NONE}`}>
                    {cve.severity === "CRITICAL" && <Flame className="w-3 h-3 inline mr-1" />}
                    {cve.severity}
                  </span>
                  {cve.cvssScore !== null && cve.cvssScore !== undefined && (
                    <span className="text-xs font-mono text-amber-400">CVSS {cve.cvssScore.toFixed(1)}</span>
                  )}
                  <a
                    href={`https://github.com/advisories/${cve.id.startsWith("CVE-") ? "" : ""}${cve.id}`}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="text-xs font-bold text-primary hover:underline font-mono"
                  >
                    {cve.id}
                  </a>
                </div>
                <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                  <Clock className="w-3 h-3" />
                  {fmtRelative(cve.publishedDate)}
                </div>
              </div>
              <p className="text-sm text-foreground/90 mt-2 leading-relaxed">{cve.description}</p>
              {cve.references.length > 0 && (
                <div className="mt-2 flex items-center gap-2 flex-wrap">
                  {cve.references.slice(0, 3).map((r, i) => (
                    <a
                      key={i}
                      href={r}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="inline-flex items-center gap-1 text-[10px] text-muted-foreground hover:text-primary truncate max-w-xs"
                    >
                      <ExternalLink className="w-2.5 h-2.5 flex-shrink-0" />
                      <span className="truncate">{new URL(r).hostname}</span>
                    </a>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function FeedPane({ sourceId, feeds }: { sourceId: string; feeds: any[] | undefined }) {
  const feed = feeds?.find((f) => f.id === sourceId);
  const { data, isLoading, isError, refetch, isFetching } = useListNewsItems({ source: sourceId });

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-xl font-bold text-primary uppercase hud-glow">{feed?.name ?? "—"}</h2>
          <p className="text-xs text-muted-foreground mt-1">
            {feed && CAT_LABEL[feed.category]} · {feed?.lang === "ko" ? "한국어" : "English"} · {feed?.desc}
          </p>
        </div>
        <button
          onClick={() => refetch()}
          disabled={isFetching}
          className="flex items-center gap-1 text-xs px-3 py-1 border border-primary/40 text-primary hover:bg-primary/15 transition-colors disabled:opacity-40"
        >
          <RefreshCw className={`w-3 h-3 ${isFetching ? "animate-spin" : ""}`} />
          새로고침
        </button>
      </div>

      {isLoading && <div className="py-20 flex justify-center"><RadarLoader /></div>}
      {isError && (
        <div className="p-4 border border-destructive bg-destructive/10 text-destructive text-sm">
          피드를 불러올 수 없습니다. 잠시 후 다시 시도해주세요.
        </div>
      )}
      {data && data.length === 0 && (
        <div className="p-8 border border-border bg-black/30 text-center text-sm text-muted-foreground">
          이 피드에 항목이 없습니다.
        </div>
      )}

      <div className="space-y-2">
        {data?.map((item, i) => (
          <a
            key={`${item.link}-${i}`}
            href={item.link}
            target="_blank"
            rel="noreferrer noopener"
            className="block hud-panel hover:border-primary/40 transition-colors"
          >
            <div className="p-3">
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-sm font-bold text-foreground hover:text-primary leading-snug flex items-center gap-1">
                  {item.title}
                  <ExternalLink className="w-3 h-3 inline opacity-50" />
                </h3>
                <span className="text-[10px] text-muted-foreground flex-shrink-0 flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {fmtRelative(item.pubDate)}
                </span>
              </div>
              {item.summary && <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed line-clamp-2">{item.summary}</p>}
            </div>
          </a>
        ))}
      </div>
    </div>
  );
}
