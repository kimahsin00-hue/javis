import { useEffect, useState } from "react";
import { useToast } from "@/hooks/use-toast";
import {
  Bell, BellOff, Plus, Trash2, Pause, Play, ExternalLink,
  AlertTriangle, RefreshCw, ShieldCheck, Settings,
} from "lucide-react";
import { ResponsiveSidePanel } from "@/components/responsive-side-panel";
import {
  listKeywords, addKeyword, removeKeyword, togglePaused,
  listHits, clearHits,
  type WatchKeyword, type WatchHit, type WatchSource,
} from "@/lib/watchlist-store";
import {
  getNotifPermission, requestNotifPermission, type PermissionState,
} from "@/lib/notify";
import { pollNow, WATCHLIST_HIT_EVENT } from "@/lib/watchlist-poller";
import { isSafeHttpUrl } from "@/lib/url-safe";

const inputCls =
  "w-full bg-black/40 border border-border px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary";

export default function WatchlistPage() {
  const { toast } = useToast();
  const [kws, setKws] = useState<WatchKeyword[]>(() => listKeywords());
  const [hits, setHits] = useState<WatchHit[]>(() => listHits());
  const [perm, setPerm] = useState<PermissionState>(() => getNotifPermission());
  const [polling, setPolling] = useState(false);

  const [keyword, setKeyword] = useState("");
  const [source, setSource] = useState<WatchSource>("both");
  const [caseSensitive, setCaseSensitive] = useState(false);

  const reload = () => {
    setKws(listKeywords());
    setHits(listHits());
  };

  useEffect(() => {
    const onStorage = () => reload();
    const onHit = (e: Event) => {
      reload();
      const detail = (e as CustomEvent<{ fresh?: WatchHit[] }>).detail;
      const count = detail?.fresh?.length ?? 0;
      if (count > 0) {
        toast({ title: `🔔 워치리스트 매치 ${count}건 추가됨` });
      }
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener(WATCHLIST_HIT_EVENT, onHit);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(WATCHLIST_HIT_EVENT, onHit);
    };
  }, [toast]);

  const submit = () => {
    if (!keyword.trim()) return;
    const added = addKeyword({ keyword, source, caseSensitive });
    if (added) {
      toast({ title: `워치리스트 추가: "${added.keyword}"` });
      setKeyword("");
      reload();
    } else {
      toast({ title: "중복된 키워드입니다", variant: "destructive" });
    }
  };

  const remove = (id: string) => {
    removeKeyword(id);
    reload();
  };

  const toggle = (id: string) => {
    togglePaused(id);
    reload();
  };

  const askPerm = async () => {
    const p = await requestNotifPermission();
    setPerm(p);
    if (p === "granted") toast({ title: "알림 권한 허용됨" });
    else if (p === "denied") toast({ title: "알림 권한 거부됨", variant: "destructive" });
  };

  const runNow = async () => {
    setPolling(true);
    try {
      const fresh = await pollNow();
      reload();
      toast({
        title: fresh.length > 0
          ? `새 매치 ${fresh.length}건 발견`
          : "새 매치 없음 (피드 점검 완료)",
      });
    } catch {
      toast({ title: "점검 실패", variant: "destructive" });
    } finally {
      setPolling(false);
    }
  };

  const wipeHits = () => {
    clearHits();
    reload();
    toast({ title: "매치 기록 삭제됨" });
  };

  return (
    <div className="flex h-full">
      <ResponsiveSidePanel
        desktopWidth="w-80"
        toggleLabel="설정"
        toggleIcon={<Settings className="w-3.5 h-3.5" />}
        drawerTitle="워치리스트 설정"
        drawerDescription="알림 권한, 키워드 추가, 점검 컨트롤"
      >
        {() => (
          <div className="p-4 space-y-4">
        <div>
          <div className="text-[9px] font-bold text-muted-foreground/50 uppercase px-1 py-2 tracking-widest flex items-center gap-2">
            <Bell className="w-3 h-3" /> 키워드 워치리스트
          </div>
          <div className="text-[11px] text-muted-foreground leading-snug">
            등록한 키워드가 보안 뉴스 또는 새 CVE에 등장하면 5분 단위로 알림을 보냅니다.
          </div>
        </div>

        {/* Permission card */}
        <div
          className={`border p-3 text-xs ${
            perm === "granted"
              ? "border-emerald-500/40 bg-emerald-500/5 text-emerald-300"
              : perm === "denied"
              ? "border-red-500/40 bg-red-500/5 text-red-300"
              : "border-amber-500/40 bg-amber-500/5 text-amber-300"
          }`}
        >
          {perm === "granted" && (
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4" />
              <span>알림 권한 허용됨</span>
            </div>
          )}
          {perm === "denied" && (
            <div className="flex items-start gap-2">
              <BellOff className="w-4 h-4 mt-0.5 shrink-0" />
              <span>알림 거부됨. 브라우저 사이트 설정에서 다시 허용해 주세요.</span>
            </div>
          )}
          {perm === "default" && (
            <div className="space-y-2">
              <div className="flex items-start gap-2">
                <Bell className="w-4 h-4 mt-0.5 shrink-0" />
                <span>매치 시 알림을 받으려면 권한을 허용하세요.</span>
              </div>
              <button
                onClick={askPerm}
                className="w-full px-3 py-1.5 bg-amber-500/20 border border-amber-500/60 hover:bg-amber-500/30 text-amber-200 uppercase tracking-wider text-xs font-bold"
              >
                알림 허용
              </button>
            </div>
          )}
          {perm === "unsupported" && (
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>이 브라우저는 알림을 지원하지 않습니다 (매치는 페이지 안에서만 보입니다).</span>
            </div>
          )}
        </div>

        {/* Add form */}
        <div className="space-y-2 border-t border-border pt-4">
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground">새 키워드</div>
          <input
            className={inputCls}
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && submit()}
            placeholder="예: ransomware, CVE-2025, 카카오"
          />
          <select className={inputCls} value={source} onChange={(e) => setSource(e.target.value as WatchSource)}>
            <option value="both">전체 (뉴스 + CVE)</option>
            <option value="news">뉴스만</option>
            <option value="cve">CVE만</option>
          </select>
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <input type="checkbox" checked={caseSensitive} onChange={(e) => setCaseSensitive(e.target.checked)} />
            대소문자 구분
          </label>
          <button
            onClick={submit}
            disabled={!keyword.trim()}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-primary/20 border border-primary text-primary hover:bg-primary/30 disabled:opacity-50 text-xs font-bold uppercase tracking-wider"
          >
            <Plus className="w-3 h-3" /> 추가
          </button>
        </div>

        <div className="space-y-2 border-t border-border pt-4">
          <button
            onClick={runNow}
            disabled={polling || kws.length === 0}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 border border-border text-xs uppercase tracking-wider hover:border-primary hover:text-primary disabled:opacity-50"
          >
            <RefreshCw className={`w-3 h-3 ${polling ? "animate-spin" : ""}`} />
            {polling ? "점검 중..." : "지금 점검"}
          </button>
        </div>
          </div>
        )}
      </ResponsiveSidePanel>

      <div className="flex-1 overflow-y-auto p-4 md:p-6 pt-12 md:pt-6 space-y-6 min-w-0">
        {/* Keywords list */}
        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-xl font-bold text-primary uppercase tracking-widest hud-glow">등록 키워드 / KEYWORDS</h2>
            <span className="text-xs text-muted-foreground">{kws.length}건</span>
          </div>
          <div className="h-px w-full bg-gradient-to-r from-primary/50 to-transparent mb-4" />
          {kws.length === 0 ? (
            <div className="border border-border p-8 text-center text-muted-foreground text-sm">
              등록된 키워드가 없습니다. 좌측 폼으로 추가하세요.
            </div>
          ) : (
            <div className="space-y-2">
              {kws.map((k) => (
                <div
                  key={k.id}
                  className={`border p-3 flex items-center gap-3 ${
                    k.paused ? "border-border/40 bg-black/20 opacity-60" : "border-border bg-black/30"
                  }`}
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-sm text-primary truncate">{k.keyword}</span>
                      <span className="text-[10px] uppercase tracking-wider text-muted-foreground border border-border px-1.5 py-0.5">
                        {k.source === "both" ? "뉴스+CVE" : k.source === "news" ? "뉴스" : "CVE"}
                      </span>
                      {k.caseSensitive && (
                        <span className="text-[10px] uppercase tracking-wider text-amber-400 border border-amber-500/40 px-1.5 py-0.5">
                          대소문자
                        </span>
                      )}
                      {k.paused && (
                        <span className="text-[10px] uppercase tracking-wider text-muted-foreground border border-border px-1.5 py-0.5">
                          일시정지
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-muted-foreground mt-1">
                      등록: {new Date(k.createdAt).toLocaleString("ko-KR")}
                    </div>
                  </div>
                  <button
                    onClick={() => toggle(k.id)}
                    className="p-2 border border-border hover:border-primary text-muted-foreground hover:text-primary"
                    title={k.paused ? "재개" : "일시정지"}
                  >
                    {k.paused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                  </button>
                  <button
                    onClick={() => remove(k.id)}
                    className="p-2 border border-border hover:border-red-500 text-muted-foreground hover:text-red-400"
                    title="삭제"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Hits */}
        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-xl font-bold text-primary uppercase tracking-widest hud-glow">매치 기록 / HITS</h2>
            <div className="flex items-center gap-3">
              <span className="text-xs text-muted-foreground">{hits.length}건</span>
              {hits.length > 0 && (
                <button
                  onClick={wipeHits}
                  className="text-[10px] uppercase tracking-wider px-2 py-1 border border-border text-muted-foreground hover:border-red-500 hover:text-red-400"
                >
                  전체 삭제
                </button>
              )}
            </div>
          </div>
          <div className="h-px w-full bg-gradient-to-r from-primary/50 to-transparent mb-4" />
          {hits.length === 0 ? (
            <div className="border border-border p-8 text-center text-muted-foreground text-sm">
              아직 매치된 항목이 없습니다.
            </div>
          ) : (
            <div className="space-y-2">
              {hits.map((h) => {
                const safe = isSafeHttpUrl(h.url);
                const Inner = (
                  <>
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <span
                        className={`text-[10px] uppercase tracking-wider px-1.5 py-0.5 border ${
                          h.source === "cve"
                            ? "border-red-500/40 text-red-400"
                            : "border-cyan-500/40 text-cyan-400"
                        }`}
                      >
                        {h.source}
                      </span>
                      <span className="text-[10px] uppercase tracking-wider text-amber-400 border border-amber-500/40 px-1.5 py-0.5">
                        🔔 {h.keyword}
                      </span>
                      <span className="text-[10px] text-muted-foreground ml-auto">
                        {new Date(h.matchedAt).toLocaleString("ko-KR")}
                      </span>
                    </div>
                    <div className="text-sm text-primary flex items-center gap-2">
                      <span className="flex-1">{h.title}</span>
                      {safe && <ExternalLink className="w-3 h-3 shrink-0" />}
                    </div>
                    {h.snippet && (
                      <div className="text-xs text-muted-foreground mt-1 line-clamp-2">{h.snippet}</div>
                    )}
                    {!safe && (
                      <div className="text-[10px] text-amber-400/80 mt-1">⚠ 안전하지 않은 링크 (열기 차단됨)</div>
                    )}
                  </>
                );
                return safe ? (
                  <a
                    key={h.id}
                    href={h.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block border border-border bg-black/30 p-3 hover:border-primary hover:bg-black/40 transition-colors"
                  >
                    {Inner}
                  </a>
                ) : (
                  <div
                    key={h.id}
                    className="block border border-border bg-black/30 p-3 cursor-not-allowed"
                  >
                    {Inner}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
