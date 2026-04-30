import { useEffect, useState } from "react";
import { Pin, Trash2, Plus, RefreshCw } from "lucide-react";
import {
  loadPins,
  loadPinsCached,
  addPin,
  removePin,
  type ContextPin,
} from "@/lib/context-pins";
import { useToast } from "@/hooks/use-toast";

export function ContextPinsCard() {
  const { toast } = useToast();
  const [pins, setPins] = useState<ContextPin[]>(() => loadPinsCached());
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  const refresh = async () => {
    const next = await loadPins();
    setPins(next);
  };

  useEffect(() => {
    void refresh();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const v = text.trim();
    if (!v) {
      toast({ title: "내용을 입력해 주세요.", variant: "destructive" });
      return;
    }
    setBusy(true);
    try {
      const next = await addPin(v);
      setPins(next);
      setText("");
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async (id: number | string) => {
    const next = await removePin(id);
    setPins(next);
  };

  return (
    <div className="bg-card/30 border border-border p-4">
      <div className="flex items-center justify-between mb-1">
        <h2 className="text-sm font-bold text-amber-300 tracking-widest uppercase flex items-center gap-2">
          <Pin className="w-4 h-4" /> 컨텍스트 핀 / CONTEXT PINS
        </h2>
        <div className="flex items-center gap-2">
          <span className="text-[10px] text-muted-foreground">{pins.length} / 20</span>
          <button
            type="button"
            onClick={() => void refresh()}
            className="text-muted-foreground hover:text-amber-300 p-1"
            title="다시 가져오기"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
      <p className="text-[11px] text-muted-foreground mb-3 leading-relaxed">
        AI가 모든 대화에 자동 참고할 항목을 고정합니다. 모든 디바이스에 자동 동기화됩니다. (256자, 최대 20개)
      </p>

      <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2 mb-3">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="예: 회사 도메인 example.com / 운영중 자산 192.168.1.10 / 담당기관 NIS"
          maxLength={256}
          className="bg-background/60 border border-border px-2 py-1.5 text-xs font-mono"
        />
        <button
          type="submit"
          disabled={busy}
          className="px-3 py-1.5 text-xs uppercase tracking-wider border border-amber-500/40 text-amber-300 hover:bg-amber-500/10 disabled:opacity-40 inline-flex items-center justify-center gap-1"
        >
          <Plus className="w-3 h-3" /> 핀
        </button>
      </form>

      {pins.length === 0 ? (
        <div className="text-[11px] text-muted-foreground/70 border border-dashed border-border/60 p-3 text-center">
          아직 핀된 컨텍스트가 없습니다.
        </div>
      ) : (
        <ul className="space-y-1.5">
          {pins.map((p) => (
            <li
              key={String(p.id)}
              className="flex items-center gap-2 border border-border bg-background/40 px-2 py-1.5 text-xs"
            >
              <span className="flex-1 truncate font-mono text-[11px] text-foreground">
                {p.text}
              </span>
              <button
                type="button"
                onClick={() => void handleRemove(p.id)}
                className="text-muted-foreground hover:text-red-400 p-1 flex-shrink-0"
                title="제거"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
