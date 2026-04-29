import { useState, useEffect } from "react";
import { StickyNote, BookTemplate, Plus, Trash2, Copy, Check } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { loadNotes, saveNotes, NOTES_UPDATED_EVENT, type Note } from "@/lib/notes-store";

interface Template {
  id: string;
  name: string;
  content: string;
}

const DEFAULT_TEMPLATES: Template[] = [
  { id: "t1", name: "URL 분석 요청", content: "다음 URL을 분석해줘:\n[URL 입력]\n\n확인할 사항:\n- 악성코드 여부\n- 도메인 평판\n- 리다이렉션 체인" },
  { id: "t2", name: "CVE 분석", content: "CVE-[ID]에 대해 분석해줘.\n\n확인할 사항:\n- 취약점 설명\n- 영향 받는 시스템\n- CVSS 점수 의미\n- 패치 방법" },
  { id: "t3", name: "피싱 이메일 분석", content: "다음 이메일 내용이 피싱인지 분석해줘:\n\n[이메일 내용 붙여넣기]\n\n발신자:\n제목:\n링크 포함 여부:" },
  { id: "t4", name: "해시 조회", content: "다음 파일 해시를 분석해줘:\n[해시 값]\n\n알고리즘: MD5 / SHA1 / SHA256 (해당 항목 선택)" },
];

const STORAGE_KEY_TEMPLATES = "zeze1_templates";

function loadTemplates(): Template[] {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY_TEMPLATES) ?? "null");
    return saved ?? DEFAULT_TEMPLATES;
  } catch {
    return DEFAULT_TEMPLATES;
  }
}

function saveTemplates(templates: Template[]) {
  localStorage.setItem(STORAGE_KEY_TEMPLATES, JSON.stringify(templates));
}

export default function NotesPage() {
  const { toast } = useToast();
  const [notes, setNotes] = useState<Note[]>(loadNotes);
  const [templates, setTemplates] = useState<Template[]>(loadTemplates);
  const [noteInput, setNoteInput] = useState("");
  const [newTplName, setNewTplName] = useState("");
  const [newTplContent, setNewTplContent] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [tab, setTab] = useState<"notes" | "templates">("notes");

  useEffect(() => { saveTemplates(templates); }, [templates]);

  // Sync notes when added externally (e.g. via voice command in HUD)
  useEffect(() => {
    const refresh = () => setNotes(loadNotes());
    window.addEventListener(NOTES_UPDATED_EVENT, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(NOTES_UPDATED_EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  // localStorage is the single source of truth — saveNotes dispatches the
  // NOTES_UPDATED_EVENT which the listener above turns back into setState.
  const addNote = () => {
    if (!noteInput.trim()) return;
    const n: Note = { id: crypto.randomUUID(), content: noteInput.trim(), createdAt: new Date().toISOString() };
    saveNotes([n, ...notes]);
    setNoteInput("");
  };

  const deleteNote = (id: string) => {
    saveNotes(notes.filter((n) => n.id !== id));
  };

  const addTemplate = () => {
    if (!newTplName.trim() || !newTplContent.trim()) return;
    const t: Template = { id: crypto.randomUUID(), name: newTplName.trim(), content: newTplContent.trim() };
    setTemplates((prev) => [...prev, t]);
    setNewTplName(""); setNewTplContent("");
    toast({ title: "템플릿 저장됨" });
  };

  const deleteTemplate = (id: string) => setTemplates((prev) => prev.filter((t) => t.id !== id));

  const copyToClipboard = async (text: string, id: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
    toast({ title: "클립보드에 복사됨" });
  };

  return (
    <div className="p-6 h-full overflow-y-auto">
      <div className="max-w-4xl mx-auto space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-primary uppercase tracking-widest hud-glow mb-2">
            메모 & 템플릿 / Notes & Templates
          </h2>
          <div className="h-px w-full bg-gradient-to-r from-primary/50 to-transparent mb-4" />
        </div>

        {/* Tabs */}
        <div className="flex gap-2">
          {(["notes", "templates"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-4 py-2 text-sm font-medium border transition-colors uppercase tracking-wider ${
                tab === t
                  ? "border-primary bg-primary/20 text-primary"
                  : "border-border text-muted-foreground hover:border-primary/50"
              }`}
            >
              {t === "notes" ? (
                <span className="flex items-center gap-2"><StickyNote className="w-4 h-4" /> 빠른 메모</span>
              ) : (
                <span className="flex items-center gap-2"><BookTemplate className="w-4 h-4" /> 프롬프트 템플릿</span>
              )}
            </button>
          ))}
        </div>

        {tab === "notes" && (
          <div className="space-y-4">
            {/* Add note */}
            <div className="bg-black/20 p-4 border border-border hud-border space-y-3">
              <textarea
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                onKeyDown={(e) => { if (e.ctrlKey && e.key === "Enter") addNote(); }}
                placeholder="조사 중 메모... (Ctrl+Enter 저장)"
                className="w-full bg-black/40 border border-border p-3 text-sm focus:border-primary outline-none resize-none h-24 placeholder:text-muted-foreground/50"
              />
              <button
                onClick={addNote}
                className="flex items-center gap-2 px-4 py-2 bg-primary/20 text-primary border border-primary/50 hover:bg-primary/30 transition-colors text-sm"
              >
                <Plus className="w-4 h-4" /> 메모 저장
              </button>
            </div>

            {/* Notes list */}
            <div className="space-y-2">
              {notes.length === 0 ? (
                <div className="text-center text-muted-foreground text-sm py-8 border border-dashed border-border">
                  저장된 메모가 없습니다.
                </div>
              ) : (
                notes.map((n) => (
                  <div key={n.id} className="p-3 border border-border bg-black/20 group hover:border-primary/30 transition-colors">
                    <div className="flex items-start justify-between gap-2">
                      <pre className="text-sm text-foreground whitespace-pre-wrap flex-1 font-mono">{n.content}</pre>
                      <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          onClick={() => copyToClipboard(n.content, n.id)}
                          className="p-1.5 hover:text-primary text-muted-foreground"
                        >
                          {copiedId === n.id ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                        <button onClick={() => deleteNote(n.id)} className="p-1.5 hover:text-destructive text-muted-foreground">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="text-[10px] text-muted-foreground/50 mt-1.5">
                      {new Date(n.createdAt).toLocaleString("ko-KR")}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {tab === "templates" && (
          <div className="space-y-4">
            {/* Add template */}
            <div className="bg-black/20 p-4 border border-border hud-border space-y-3">
              <h3 className="text-sm font-bold text-muted-foreground uppercase">새 템플릿 추가</h3>
              <input
                value={newTplName}
                onChange={(e) => setNewTplName(e.target.value)}
                placeholder="템플릿 이름 (예: APT 분석)"
                className="w-full bg-black/40 border border-border p-2 text-sm focus:border-primary outline-none placeholder:text-muted-foreground/50"
              />
              <textarea
                value={newTplContent}
                onChange={(e) => setNewTplContent(e.target.value)}
                placeholder="템플릿 내용 (채팅에 붙여넣을 프롬프트)"
                className="w-full bg-black/40 border border-border p-3 text-sm focus:border-primary outline-none resize-none h-28 placeholder:text-muted-foreground/50"
              />
              <button
                onClick={addTemplate}
                className="flex items-center gap-2 px-4 py-2 bg-primary/20 text-primary border border-primary/50 hover:bg-primary/30 transition-colors text-sm"
              >
                <Plus className="w-4 h-4" /> 템플릿 저장
              </button>
            </div>

            {/* Templates list */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {templates.map((t) => (
                <div key={t.id} className="p-4 border border-border bg-black/20 group hover:border-primary/30 transition-colors space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm text-primary">{t.name}</span>
                    <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button
                        onClick={() => copyToClipboard(t.content, t.id)}
                        className="p-1.5 hover:text-primary text-muted-foreground"
                        title="클립보드 복사"
                      >
                        {copiedId === t.id ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        onClick={() => deleteTemplate(t.id)}
                        className="p-1.5 hover:text-destructive text-muted-foreground"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <pre className="text-xs text-muted-foreground whitespace-pre-wrap line-clamp-4 font-mono">{t.content}</pre>
                  <button
                    onClick={() => copyToClipboard(t.content, t.id)}
                    className="w-full text-xs py-1.5 bg-primary/10 text-primary border border-primary/30 hover:bg-primary/20 transition-colors"
                  >
                    채팅에 붙여넣기용 복사
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
