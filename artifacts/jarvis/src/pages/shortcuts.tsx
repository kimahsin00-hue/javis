import { useState, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { 
  useListShortcuts, useCreateShortcut, useDeleteShortcut, getListShortcutsQueryKey,
  useListMacros, useCreateMacro, useDeleteMacro, getListMacrosQueryKey 
} from "@workspace/api-client-react";
import { Trash2, ExternalLink, Zap, Plus, Layers } from "lucide-react";
import { RadarLoader } from "@/components/ui/radar-loader";
import { useToast } from "@/hooks/use-toast";

export default function ShortcutsPage() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data: shortcuts, isLoading: loadingShortcuts } = useListShortcuts();
  const { data: macros, isLoading: loadingMacros } = useListMacros();

  const createShortcut = useCreateShortcut();
  const deleteShortcut = useDeleteShortcut();
  const createMacro = useCreateMacro();
  const deleteMacro = useDeleteMacro();

  // Shortcut form state
  const [sTrigger, setSTrigger] = useState("");
  const [sUrl, setSUrl] = useState("");
  const [sLabel, setSLabel] = useState("");

  // Macro form state
  const [mName, setMName] = useState("");
  const [mTrigger, setMTrigger] = useState("");
  const [mUrls, setMUrls] = useState(""); // comma separated

  const handleAddShortcut = (e: React.FormEvent) => {
    e.preventDefault();
    createShortcut.mutate({ data: { trigger: sTrigger, url: sUrl, label: sLabel } }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListShortcutsQueryKey() });
        setSTrigger(""); setSUrl(""); setSLabel("");
        toast({ title: "단축어 추가됨" });
      }
    });
  };

  const handleAddMacro = (e: React.FormEvent) => {
    e.preventDefault();
    const urlsArray = mUrls.split(',').map(u => u.trim()).filter(Boolean);
    if(urlsArray.length === 0) return;

    createMacro.mutate({ data: { name: mName, trigger: mTrigger, urls: urlsArray } }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListMacrosQueryKey() });
        setMName(""); setMTrigger(""); setMUrls("");
        toast({ title: "매크로 추가됨" });
      }
    });
  };

  return (
    <div className="p-6 h-full overflow-y-auto">
      <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-8">
        
        {/* Shortcuts Panel */}
        <div className="space-y-6">
          <div>
            <h2 className="text-xl font-bold text-primary uppercase flex items-center gap-2 mb-2 hud-glow">
              <Zap className="w-5 h-5" /> 단축어 / Shortcuts
            </h2>
            <div className="h-px w-full bg-gradient-to-r from-primary/50 to-transparent" />
          </div>

          <form onSubmit={handleAddShortcut} className="bg-black/20 p-4 border border-border space-y-4 hud-border">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">트리거 단어</label>
                <input required value={sTrigger} onChange={e => setSTrigger(e.target.value)} placeholder="예: 구글" className="w-full bg-black/40 border border-border p-2 text-sm focus:border-primary outline-none" />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">라벨</label>
                <input required value={sLabel} onChange={e => setSLabel(e.target.value)} placeholder="예: Google 검색" className="w-full bg-black/40 border border-border p-2 text-sm focus:border-primary outline-none" />
              </div>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">URL (https:// 포함)</label>
              <input required type="url" value={sUrl} onChange={e => setSUrl(e.target.value)} placeholder="https://google.com" className="w-full bg-black/40 border border-border p-2 text-sm focus:border-primary outline-none" />
            </div>
            <button disabled={createShortcut.isPending} className="w-full py-2 bg-primary/20 text-primary border border-primary/50 hover:bg-primary/30 transition-colors text-sm flex items-center justify-center gap-2">
              <Plus className="w-4 h-4" /> 등록
            </button>
          </form>

          <div className="space-y-2">
            {loadingShortcuts ? <RadarLoader /> : shortcuts?.map(s => (
              <div key={s.id} className="flex items-center justify-between p-3 border border-border bg-black/20 hover:border-primary/30 transition-colors group">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-primary">[{s.trigger}]</span>
                    <span className="text-sm">{s.label}</span>
                  </div>
                  <a href={s.url} target="_blank" rel="noreferrer" className="text-xs text-muted-foreground hover:text-primary flex items-center gap-1 mt-1 truncate max-w-[200px]">
                    {s.url} <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <button onClick={() => deleteShortcut.mutate({id: s.id}, { onSuccess: () => queryClient.invalidateQueries({queryKey: getListShortcutsQueryKey()})})} className="p-2 text-muted-foreground hover:text-destructive opacity-0 group-hover:opacity-100 transition-opacity">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
            {shortcuts?.length === 0 && <div className="text-sm text-muted-foreground text-center py-4 border border-dashed border-border">등록된 단축어가 없습니다.</div>}
          </div>
        </div>

        {/* Macros Panel */}
        <div className="space-y-6">
          <div>
            <h2 className="text-xl font-bold text-primary uppercase flex items-center gap-2 mb-2 hud-glow">
              <Layers className="w-5 h-5" /> 매크로 / Macros
            </h2>
            <div className="h-px w-full bg-gradient-to-r from-primary/50 to-transparent" />
          </div>

          <form onSubmit={handleAddMacro} className="bg-black/20 p-4 border border-border space-y-4 hud-border">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">매크로 이름</label>
                <input required value={mName} onChange={e => setMName(e.target.value)} placeholder="예: 오신트 시작" className="w-full bg-black/40 border border-border p-2 text-sm focus:border-primary outline-none" />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">트리거 단어</label>
                <input required value={mTrigger} onChange={e => setMTrigger(e.target.value)} placeholder="예: 정찰" className="w-full bg-black/40 border border-border p-2 text-sm focus:border-primary outline-none" />
              </div>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">URL 목록 (콤마로 구분)</label>
              <textarea required value={mUrls} onChange={e => setMUrls(e.target.value)} placeholder="https://shodan.io, https://virustotal.com" className="w-full bg-black/40 border border-border p-2 text-sm focus:border-primary outline-none resize-none h-20" />
            </div>
            <button disabled={createMacro.isPending} className="w-full py-2 bg-primary/20 text-primary border border-primary/50 hover:bg-primary/30 transition-colors text-sm flex items-center justify-center gap-2">
              <Plus className="w-4 h-4" /> 등록
            </button>
          </form>

          <div className="space-y-2">
            {loadingMacros ? <RadarLoader /> : macros?.map(m => (
              <div key={m.id} className="flex items-start justify-between p-3 border border-border bg-black/20 hover:border-primary/30 transition-colors group">
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-amber-500">[{m.trigger}]</span>
                    <span className="text-sm font-medium">{m.name}</span>
                  </div>
                  <div className="mt-2 space-y-1">
                    {m.urls.map((u, i) => (
                      <a key={i} href={u} target="_blank" rel="noreferrer" className="text-[11px] text-muted-foreground hover:text-primary flex items-center gap-1 truncate w-[90%]">
                        <ExternalLink className="w-3 h-3 min-w-[12px]" /> {u}
                      </a>
                    ))}
                  </div>
                  <button onClick={() => { m.urls.forEach(u => window.open(u, '_blank')) }} className="mt-3 text-xs px-3 py-1 bg-amber-500/20 text-amber-500 border border-amber-500/50 hover:bg-amber-500/30">
                    전체 열기
                  </button>
                </div>
                <button onClick={() => deleteMacro.mutate({id: m.id}, { onSuccess: () => queryClient.invalidateQueries({queryKey: getListMacrosQueryKey()})})} className="p-2 text-muted-foreground hover:text-destructive opacity-0 group-hover:opacity-100 transition-opacity">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
            {macros?.length === 0 && <div className="text-sm text-muted-foreground text-center py-4 border border-dashed border-border">등록된 매크로가 없습니다.</div>}
          </div>
        </div>

      </div>
    </div>
  );
}
