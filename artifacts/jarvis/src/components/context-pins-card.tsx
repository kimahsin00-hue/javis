import { useEffect, useState } from "react";
import { Pin, Trash2, Plus } from "lucide-react";
import {
  loadPins,
  addPin,
  removePin,
  type ContextPin,
} from "@/lib/context-pins";
import { useToast } from "@/hooks/use-toast";

export function ContextPinsCard() {
  const { toast } = useToast();
  const [pins, setPins] = useState<ContextPin[]>([]);
  const [label, setLabel] = useState("");
  const [value, setValue] = useState("");

  useEffect(() => {
    setPins(loadPins());
  }, []);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const l = label.trim();
    const v = value.trim();
    if (!l || !v) {
      toast({ title: "라벨과 값을 모두 입력해 주세요.", variant: "destructive" });
      return;
    }
    const next = addPin(l, v);
    setPins(next);
    setLabel("");
    setValue("");
  };

  const handleRemove = (id: string) => {
    setPins(removePin(id));
  };

  return (
    <div className="bg-card/30 border border-border p-4">
      <div className="flex items-center justify-between mb-1">
        <h2 className="text-sm font-bold text-amber-300 tracking-widest uppercase flex items-center gap-2">
          <Pin className="w-4 h-4" /> 컨텍스트 핀 / CONTEXT PINS
        </h2>
        <span className="text-[10px] text-muted-foreground">{pins.length} / 20</span>
      </div>
      <p className="text-[11px] text-muted-foreground mb-3 leading-relaxed">
        AI가 모든 대화에 자동 참고할 항목을 고정합니다. 자주 쓰는 자산/도메인/계정을
        등록해 두면 매번 설명할 필요가 없습니다. (값은 256자, 최대 20개)
      </p>

      <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-[1fr_2fr_auto] gap-2 mb-3">
        <input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="라벨 (예: 회사 도메인)"
          maxLength={64}
          className="bg-background/60 border border-border px-2 py-1.5 text-xs font-mono"
        />
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="값 (예: example.com, 운영중인 자산 IP, 담당 기관 등)"
          maxLength={256}
          className="bg-background/60 border border-border px-2 py-1.5 text-xs font-mono"
        />
        <button
          type="submit"
          className="px-3 py-1.5 text-xs uppercase tracking-wider border border-amber-500/40 text-amber-300 hover:bg-amber-500/10 inline-flex items-center justify-center gap-1"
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
              key={p.id}
              className="flex items-center gap-2 border border-border bg-background/40 px-2 py-1.5 text-xs"
            >
              <span className="text-amber-300/90 font-mono text-[11px] flex-shrink-0 max-w-[30%] truncate">
                {p.label}
              </span>
              <span className="text-muted-foreground">::</span>
              <span className="flex-1 truncate font-mono text-[11px] text-foreground">
                {p.value}
              </span>
              <button
                type="button"
                onClick={() => handleRemove(p.id)}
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
