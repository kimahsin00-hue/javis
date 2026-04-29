import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useListIocs, useCreateIoc, useDeleteIoc, getListIocsQueryKey } from "@workspace/api-client-react";
import { Trash2, Plus, Shield, Search } from "lucide-react";
import { RadarLoader } from "@/components/ui/radar-loader";
import { useToast } from "@/hooks/use-toast";

const IOC_TYPES = ["ip", "domain", "url", "hash", "email", "other"] as const;
type IocType = typeof IOC_TYPES[number];

const TYPE_COLORS: Record<IocType, string> = {
  ip: "text-cyan-400 border-cyan-500/40 bg-cyan-500/10",
  domain: "text-blue-400 border-blue-500/40 bg-blue-500/10",
  url: "text-purple-400 border-purple-500/40 bg-purple-500/10",
  hash: "text-amber-400 border-amber-500/40 bg-amber-500/10",
  email: "text-emerald-400 border-emerald-500/40 bg-emerald-500/10",
  other: "text-muted-foreground border-border bg-black/20",
};

export default function IocPage() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { data: iocs, isLoading } = useListIocs();
  const createIoc = useCreateIoc();
  const deleteIoc = useDeleteIoc();

  const [type, setType] = useState<IocType>("ip");
  const [value, setValue] = useState("");
  const [tags, setTags] = useState("");
  const [notes, setNotes] = useState("");
  const [filter, setFilter] = useState("");
  const [filterType, setFilterType] = useState<IocType | "all">("all");

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!value.trim()) return;
    createIoc.mutate(
      {
        data: {
          type,
          value: value.trim(),
          tags: tags.split(",").map((t) => t.trim()).filter(Boolean),
          notes: notes.trim() || undefined,
        },
      },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListIocsQueryKey() });
          setValue(""); setTags(""); setNotes("");
          toast({ title: "IOC 추가됨" });
        },
        onError: () => toast({ title: "오류", description: "IOC 추가 실패", variant: "destructive" }),
      },
    );
  };

  const handleDelete = (id: number) => {
    deleteIoc.mutate({ id }, {
      onSuccess: () => queryClient.invalidateQueries({ queryKey: getListIocsQueryKey() }),
    });
  };

  const filtered = (iocs ?? []).filter((i) => {
    const matchType = filterType === "all" || i.type === filterType;
    const matchSearch = !filter || i.value.toLowerCase().includes(filter.toLowerCase()) ||
      i.notes?.toLowerCase().includes(filter.toLowerCase()) ||
      i.tags.some((t) => t.toLowerCase().includes(filter.toLowerCase()));
    return matchType && matchSearch;
  });

  return (
    <div className="p-6 h-full overflow-y-auto">
      <div className="max-w-5xl mx-auto space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-primary uppercase tracking-widest hud-glow mb-2 flex items-center gap-3">
            <Shield className="w-6 h-6" /> IOC 관리 / Indicator of Compromise
          </h2>
          <div className="h-px w-full bg-gradient-to-r from-primary/50 to-transparent mb-4" />
          <p className="text-xs text-muted-foreground">IP, 도메인, URL, 해시, 이메일 등 침해지표를 저장·관리합니다.</p>
        </div>

        {/* Add form */}
        <form onSubmit={handleAdd} className="bg-black/20 p-5 border border-border hud-border space-y-4">
          <h3 className="text-sm font-bold text-primary uppercase tracking-wider">IOC 추가</h3>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">유형</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as IocType)}
                className="w-full bg-black/40 border border-border p-2 text-sm focus:border-primary outline-none"
              >
                {IOC_TYPES.map((t) => (
                  <option key={t} value={t}>{t.toUpperCase()}</option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="text-xs text-muted-foreground mb-1 block">값 (IOC)</label>
              <input
                required
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder="예: 192.168.1.1, evil.com, abc123hash..."
                className="w-full bg-black/40 border border-border p-2 text-sm focus:border-primary outline-none font-mono"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">태그 (콤마 구분)</label>
              <input
                value={tags}
                onChange={(e) => setTags(e.target.value)}
                placeholder="예: APT38, 랜섬웨어, C2"
                className="w-full bg-black/40 border border-border p-2 text-sm focus:border-primary outline-none"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">메모</label>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="추가 설명..."
                className="w-full bg-black/40 border border-border p-2 text-sm focus:border-primary outline-none"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={createIoc.isPending}
            className="flex items-center gap-2 px-4 py-2 bg-primary/20 text-primary border border-primary/50 hover:bg-primary/30 transition-colors text-sm"
          >
            <Plus className="w-4 h-4" /> IOC 등록
          </button>
        </form>

        {/* Filter */}
        <div className="flex flex-wrap gap-2 items-center">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="검색..."
              className="w-full bg-black/40 border border-border pl-8 p-2 text-sm focus:border-primary outline-none"
            />
          </div>
          {(["all", ...IOC_TYPES] as const).map((t) => (
            <button
              key={t}
              onClick={() => setFilterType(t)}
              className={`px-3 py-1.5 text-xs border transition-colors ${
                filterType === t
                  ? "border-primary bg-primary/20 text-primary"
                  : "border-border text-muted-foreground hover:border-primary/40"
              }`}
            >
              {t === "all" ? "전체" : t.toUpperCase()}
            </button>
          ))}
          <span className="text-xs text-muted-foreground ml-auto">
            {filtered.length}개
          </span>
        </div>

        {/* IOC list */}
        {isLoading ? (
          <div className="flex justify-center py-8"><RadarLoader /></div>
        ) : filtered.length === 0 ? (
          <div className="text-center text-muted-foreground text-sm py-10 border border-dashed border-border">
            등록된 IOC가 없습니다.
          </div>
        ) : (
          <div className="space-y-2">
            {filtered.map((ioc) => (
              <div
                key={ioc.id}
                className="flex items-start justify-between p-3 border border-border bg-black/20 hover:border-primary/30 transition-colors group"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 border rounded ${TYPE_COLORS[ioc.type as IocType] ?? TYPE_COLORS.other}`}>
                      {ioc.type.toUpperCase()}
                    </span>
                    <span className="font-mono text-sm text-foreground break-all">{ioc.value}</span>
                  </div>
                  <div className="flex gap-1.5 mt-1.5 flex-wrap">
                    {ioc.tags.map((tag) => (
                      <span key={tag} className="text-[10px] px-1.5 py-0.5 bg-amber-500/10 text-amber-400 border border-amber-500/30 rounded">
                        {tag}
                      </span>
                    ))}
                  </div>
                  {ioc.notes && (
                    <p className="text-xs text-muted-foreground mt-1">{ioc.notes}</p>
                  )}
                  <p className="text-[10px] text-muted-foreground/40 mt-1">
                    {new Date(ioc.createdAt).toLocaleString("ko-KR")}
                  </p>
                </div>
                <button
                  onClick={() => handleDelete(ioc.id)}
                  className="p-2 text-muted-foreground hover:text-destructive opacity-0 group-hover:opacity-100 transition-opacity ml-2 flex-shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
