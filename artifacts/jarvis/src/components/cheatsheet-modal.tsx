import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Keyboard } from "lucide-react";

interface ShortcutRow {
  keys: string[];
  label: string;
}

const GROUPS: { name: string; rows: ShortcutRow[] }[] = [
  {
    name: "전역",
    rows: [
      { keys: ["Ctrl/⌘", "K"], label: "커맨드 팔레트 열기" },
      { keys: ["Ctrl/⌘", "M"], label: "마이크 토글" },
      { keys: ["Ctrl/⌘", "N"], label: "새 세션 시작" },
      { keys: ["Space"], label: "PTT (입력창 밖에서 누르고 있는 동안 음성)" },
      { keys: ["?"], label: "이 도움말 열기" },
    ],
  },
  {
    name: "커맨드 팔레트",
    rows: [
      { keys: ["↑", "↓"], label: "항목 이동" },
      { keys: ["Enter"], label: "선택" },
      { keys: ["Ctrl/⌘", "Enter"], label: "자연어로 해석" },
      { keys: ["Esc"], label: "닫기" },
    ],
  },
  {
    name: "메인 콘솔 / 캘린더",
    rows: [
      { keys: ["메시지에 포함"], label: '"내일 10시 병원 예약" 같이 자연어 입력하면 캘린더 등록 제안' },
      { keys: ["📎 드롭"], label: "채팅 입력창에 파일 드래그하면 분석" },
    ],
  },
];

export function CheatsheetModal({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl bg-background border-border">
        <DialogHeader>
          <DialogTitle className="text-primary tracking-widest uppercase flex items-center gap-2">
            <Keyboard className="w-4 h-4" /> 단축키 / SHORTCUTS
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            ?로 언제든 다시 열 수 있습니다.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 max-h-[60vh] overflow-auto pr-1">
          {GROUPS.map((g) => (
            <div key={g.name} className="space-y-1.5">
              <div className="text-[10px] tracking-[0.2em] uppercase text-muted-foreground/60 border-b border-border/60 pb-1">
                ── {g.name} ──
              </div>
              <ul className="space-y-1">
                {g.rows.map((r, i) => (
                  <li key={i} className="flex items-center justify-between text-xs gap-3">
                    <span className="text-foreground/90 flex-1">{r.label}</span>
                    <span className="flex gap-1 flex-shrink-0">
                      {r.keys.map((k, j) => (
                        <kbd
                          key={j}
                          className="px-1.5 py-0.5 border border-primary/40 text-primary/80 font-mono text-[10px]"
                        >
                          {k}
                        </kbd>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
