import { useMemo, useState } from "react";
import {
  useListEvents,
  useCreateEvent,
  useDeleteEvent,
  getListEventsQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { CalendarDays, Plus, Trash2, MapPin, Clock, Sparkles, Loader2 } from "lucide-react";

interface ParsedEventResp {
  ok: boolean;
  title: string | null;
  startAt: string | null;
  endAt: string | null;
  location: string | null;
  notes: string | null;
  message: string;
}

const fmt = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  weekday: "short",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

function formatKst(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return fmt.format(d);
}

// Convert local datetime-local <input> string ("YYYY-MM-DDTHH:mm") to ISO assuming KST
function localToIso(local: string): string | null {
  if (!local) return null;
  // Treat input as KST (+09:00). The Date() constructor would treat it as local browser TZ;
  // explicitly attach +09:00 to be deterministic.
  const iso = `${local}:00+09:00`;
  const d = new Date(iso);
  return isNaN(d.getTime()) ? null : d.toISOString();
}

export default function CalendarPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { data: events = [], isLoading } = useListEvents();
  const createMut = useCreateEvent();
  const deleteMut = useDeleteEvent();

  const [title, setTitle] = useState("");
  const [startLocal, setStartLocal] = useState("");
  const [endLocal, setEndLocal] = useState("");
  const [location, setLocation] = useState("");
  const [notes, setNotes] = useState("");

  const [nlText, setNlText] = useState("");
  const [nlBusy, setNlBusy] = useState(false);
  const [nlPreview, setNlPreview] = useState<ParsedEventResp | null>(null);
  const [nlError, setNlError] = useState<string | null>(null);

  const { upcoming, past } = useMemo(() => {
    const now = Date.now();
    const up: typeof events = [];
    const ps: typeof events = [];
    for (const ev of events) {
      const t = new Date(ev.startAt).getTime();
      if (isNaN(t) || t >= now) up.push(ev);
      else ps.push(ev);
    }
    return { upcoming: up, past: ps.reverse() };
  }, [events]);

  const refresh = () => qc.invalidateQueries({ queryKey: getListEventsQueryKey() });

  const handleManualAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const t = title.trim();
    const startIso = localToIso(startLocal);
    if (!t || !startIso) {
      toast({ title: "제목과 시작 시간이 필요합니다.", variant: "destructive" });
      return;
    }
    try {
      await createMut.mutateAsync({
        data: {
          title: t,
          startAt: startIso,
          endAt: localToIso(endLocal),
          location: location.trim() || null,
          notes: notes.trim() || null,
          source: "manual",
        },
      });
      setTitle("");
      setStartLocal("");
      setEndLocal("");
      setLocation("");
      setNotes("");
      await refresh();
      toast({ title: "일정이 추가되었습니다." });
    } catch (err: any) {
      toast({ title: "등록 실패", description: err?.message ?? String(err), variant: "destructive" });
    }
  };

  const handleParseNl = async () => {
    const text = nlText.trim();
    if (!text) return;
    setNlBusy(true);
    setNlError(null);
    setNlPreview(null);
    try {
      const base = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
      const r = await fetch(`${base}/api/events/parse-nl`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, nowIso: new Date().toISOString() }),
      });
      const j = (await r.json()) as ParsedEventResp & { error?: string };
      if (!r.ok) throw new Error(j.error ?? "파싱 실패");
      setNlPreview(j);
    } catch (err: any) {
      setNlError(err?.message ?? String(err));
    } finally {
      setNlBusy(false);
    }
  };

  const handleConfirmNl = async () => {
    if (!nlPreview?.ok || !nlPreview.startAt || !nlPreview.title) return;
    try {
      await createMut.mutateAsync({
        data: {
          title: nlPreview.title,
          startAt: nlPreview.startAt,
          endAt: nlPreview.endAt ?? null,
          location: nlPreview.location ?? null,
          notes: nlPreview.notes ?? null,
          source: "nl",
        },
      });
      setNlText("");
      setNlPreview(null);
      await refresh();
      toast({ title: "일정이 추가되었습니다." });
    } catch (err: any) {
      toast({ title: "등록 실패", description: err?.message ?? String(err), variant: "destructive" });
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm("이 일정을 삭제할까요?")) return;
    try {
      await deleteMut.mutateAsync({ id });
      await refresh();
    } catch (err: any) {
      toast({ title: "삭제 실패", description: err?.message ?? String(err), variant: "destructive" });
    }
  };

  return (
    <div className="h-full overflow-auto p-6 space-y-6">
      <header className="flex items-center gap-3 border-b border-border pb-4">
        <CalendarDays className="w-6 h-6 text-primary hud-glow" />
        <div>
          <h1 className="text-xl font-bold tracking-widest text-primary uppercase">캘린더 / SCHEDULE</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            수동 등록 또는 자연어로 일정을 잡으세요. 메인 채팅에서 "5월 12일 10시 병원 예약" 같이 입력해도 됩니다.
          </p>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Natural language */}
        <section className="border border-border bg-card/40 p-4 space-y-3">
          <h2 className="text-sm tracking-widest uppercase text-amber-300 flex items-center gap-2">
            <Sparkles className="w-4 h-4" /> 자연어 등록
          </h2>
          <textarea
            value={nlText}
            onChange={(e) => setNlText(e.target.value)}
            placeholder='예: "내일 오후 3시 강남에서 디자인 리뷰", "5월 12일 10시20분 병원 예약"'
            rows={3}
            className="w-full bg-background/60 border border-border px-2 py-1.5 text-sm font-mono"
          />
          <div className="flex gap-2">
            <button
              onClick={handleParseNl}
              disabled={!nlText.trim() || nlBusy}
              className="px-3 py-1.5 text-xs uppercase tracking-wider border border-amber-500/40 text-amber-300 hover:bg-amber-500/10 disabled:opacity-50 inline-flex items-center gap-2"
            >
              {nlBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
              해석
            </button>
            {nlPreview?.ok && (
              <button
                onClick={handleConfirmNl}
                className="px-3 py-1.5 text-xs uppercase tracking-wider border border-primary text-primary hover:bg-primary/10"
              >
                ✓ 등록 확정
              </button>
            )}
          </div>
          {nlError && (
            <div className="border border-red-500/40 bg-red-500/5 text-red-300 text-xs p-2">{nlError}</div>
          )}
          {nlPreview && (
            <div className="border border-border bg-background/40 text-xs p-2 space-y-1">
              <div className="text-muted-foreground">{nlPreview.message}</div>
              {nlPreview.ok ? (
                <ul className="font-mono space-y-0.5">
                  {nlPreview.title && <li>제목: <span className="text-primary">{nlPreview.title}</span></li>}
                  {nlPreview.startAt && <li>시작: {formatKst(nlPreview.startAt)}</li>}
                  {nlPreview.endAt && <li>종료: {formatKst(nlPreview.endAt)}</li>}
                  {nlPreview.location && <li>장소: {nlPreview.location}</li>}
                  {nlPreview.notes && <li>메모: {nlPreview.notes}</li>}
                </ul>
              ) : (
                <div className="text-amber-300/80">시간 정보가 부족합니다. 다시 입력해주세요.</div>
              )}
            </div>
          )}
        </section>

        {/* Manual */}
        <section className="border border-border bg-card/40 p-4">
          <h2 className="text-sm tracking-widest uppercase text-primary mb-3">직접 등록</h2>
          <form onSubmit={handleManualAdd} className="space-y-2 text-sm">
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="제목 *"
              className="w-full bg-background/60 border border-border px-2 py-1.5 font-mono"
            />
            <div className="grid grid-cols-2 gap-2">
              <label className="text-[10px] tracking-widest uppercase text-muted-foreground">
                시작 (KST) *
                <input
                  type="datetime-local"
                  value={startLocal}
                  onChange={(e) => setStartLocal(e.target.value)}
                  className="w-full bg-background/60 border border-border px-2 py-1.5 font-mono mt-1"
                />
              </label>
              <label className="text-[10px] tracking-widest uppercase text-muted-foreground">
                종료 (KST)
                <input
                  type="datetime-local"
                  value={endLocal}
                  onChange={(e) => setEndLocal(e.target.value)}
                  className="w-full bg-background/60 border border-border px-2 py-1.5 font-mono mt-1"
                />
              </label>
            </div>
            <input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="장소 (선택)"
              className="w-full bg-background/60 border border-border px-2 py-1.5 font-mono"
            />
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="메모 (선택)"
              rows={2}
              className="w-full bg-background/60 border border-border px-2 py-1.5 font-mono"
            />
            <button
              type="submit"
              className="w-full px-3 py-1.5 text-xs uppercase tracking-wider border border-primary text-primary hover:bg-primary/10 inline-flex items-center justify-center gap-2"
            >
              <Plus className="w-3 h-3" /> 추가
            </button>
          </form>
        </section>
      </div>

      <section className="space-y-2">
        <h2 className="text-sm tracking-widest uppercase text-primary border-b border-border pb-1">
          예정 / Upcoming <span className="text-muted-foreground/60">{upcoming.length}건</span>
        </h2>
        {isLoading ? (
          <div className="text-sm text-muted-foreground p-3">불러오는 중...</div>
        ) : upcoming.length === 0 ? (
          <div className="text-sm text-muted-foreground border border-border bg-card/20 p-3">
            예정된 일정이 없습니다.
          </div>
        ) : (
          <ul className="space-y-1.5">
            {upcoming.map((ev) => (
              <EventRow key={ev.id} ev={ev} onDelete={handleDelete} />
            ))}
          </ul>
        )}
      </section>

      {past.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm tracking-widest uppercase text-muted-foreground border-b border-border pb-1">
            지난 일정 <span className="text-muted-foreground/60">{past.length}건</span>
          </h2>
          <ul className="space-y-1.5 opacity-60">
            {past.slice(0, 20).map((ev) => (
              <EventRow key={ev.id} ev={ev} onDelete={handleDelete} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

interface EventRowItem {
  id: number;
  title: string;
  startAt: string;
  endAt?: string | null;
  location?: string | null;
  notes?: string | null;
  source: string;
}

function EventRow({
  ev,
  onDelete,
}: {
  ev: EventRowItem;
  onDelete: (id: number) => void;
}) {
  return (
    <li className="border border-border bg-card/30 p-2.5 flex items-center gap-3">
      <div className="flex-shrink-0 w-32 text-[10px] tracking-wider text-primary font-mono">
        <Clock className="w-3 h-3 inline mr-1" />
        {formatKst(ev.startAt)}
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-sm text-foreground truncate">{ev.title}</div>
        <div className="text-[10px] text-muted-foreground flex items-center gap-3 mt-0.5">
          {ev.location && (
            <span className="inline-flex items-center gap-1">
              <MapPin className="w-3 h-3" />
              {ev.location}
            </span>
          )}
          {ev.endAt && <span>~ {formatKst(ev.endAt)}</span>}
          <span className="text-muted-foreground/60 uppercase tracking-wider">{ev.source}</span>
        </div>
        {ev.notes && <div className="text-[10px] text-muted-foreground/80 mt-0.5 truncate">{ev.notes}</div>}
      </div>
      <button
        onClick={() => onDelete(ev.id)}
        className="text-muted-foreground hover:text-red-400 p-1"
        title="삭제"
      >
        <Trash2 className="w-3.5 h-3.5" />
      </button>
    </li>
  );
}
