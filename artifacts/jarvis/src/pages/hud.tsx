import { useState, useEffect, useRef, useCallback } from "react";
import {
  useListConversations, useGetConversation, useCreateConversation,
  useDeleteConversation, getListConversationsQueryKey, getGetConversationQueryKey,
  useGetPrefs, useSummarizeConversation, useGenerateReport,
  useListShortcuts, useListMacros,
} from "@workspace/api-client-react";
import { buildTriggers, matchTrigger } from "@/lib/trigger-match";
import { detectIntent, formatTimeNow, formatDateNow } from "@/lib/voice-intents";
import { detectCalendarIntent } from "@/lib/calendar-intent";
import { pinsAsContextLine } from "@/lib/context-pins";
import { addNote as addStoredNote } from "@/lib/notes-store";
import { getListEventsQueryKey } from "@workspace/api-client-react";
import { useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { streamChat } from "@/lib/chat-stream";
import { fetchTtsBlob } from "@/lib/tts";
import { playTtsBlob, stopTts } from "@/lib/tts-player";
import { setAudioOutput } from "@/lib/audio-devices";
import { RadarLoader } from "@/components/ui/radar-loader";
import { Dashboard } from "@/components/dashboard";
import { Send, Plus, Trash2, Mic, MicOff, Download, FileText, X, Copy, Check, FileDown, Paperclip, Upload, Loader2, FileWarning, Image as ImageIcon, MessagesSquare } from "lucide-react";
import { Sheet, SheetContent, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { PERSONAS } from "@/lib/personas";
import { useToast } from "@/hooks/use-toast";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

const URL_PATTERN = /^https?:\/\/[^\s]+$/i;
const IP_PATTERN = /^(\d{1,3}\.){3}\d{1,3}$/;
const HASH_PATTERN = /^[a-f0-9]{32}$|^[a-f0-9]{40}$|^[a-f0-9]{64}$/i;
const DOMAIN_PATTERN = /^([a-zA-Z0-9]([a-zA-Z0-9\-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,}$/;

function detectClipboardType(text: string): string | null {
  const t = text.trim();
  if (URL_PATTERN.test(t)) return "URL";
  if (IP_PATTERN.test(t)) return "IP 주소";
  if (HASH_PATTERN.test(t)) return "파일 해시";
  if (DOMAIN_PATTERN.test(t)) return "도메인";
  return null;
}

function CodeBlock({ children, className }: { children: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard.writeText(children);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <div className="relative group my-2">
      <button
        onClick={copy}
        className="absolute top-2 right-2 p-1 bg-black/60 border border-border opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-primary"
      >
        {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
      </button>
      <pre className={`overflow-x-auto text-xs p-3 bg-black/60 border border-border font-mono leading-relaxed ${className ?? ""}`}>
        <code>{children}</code>
      </pre>
    </div>
  );
}

export default function HudPage() {
  const queryClient = useQueryClient();
  const [, setLocation] = useLocation();
  const { data: conversations, isLoading: loadingConvos } = useListConversations();
  const createConvo = useCreateConversation();
  const deleteConvo = useDeleteConversation();
  const { data: prefs } = useGetPrefs();
  const { data: shortcuts } = useListShortcuts();
  const { data: macros } = useListMacros();
  const summarize = useSummarizeConversation();
  const generateReport = useGenerateReport();

  const [activeId, setActiveId] = useState<number | null>(null);
  const { data: conversation, isLoading: loadingChat } = useGetConversation(activeId!, {
    query: { enabled: !!activeId, queryKey: getGetConversationQueryKey(activeId!) }
  });

  const [input, setInput] = useState("");
  const [streamingDelta, setStreamingDelta] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [isVoiceListening, setIsVoiceListening] = useState(false);
  const [summaryText, setSummaryText] = useState<string | null>(null);
  const [clipboardHint, setClipboardHint] = useState<{ type: string; value: string } | null>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [isAnalyzingFile, setIsAnalyzingFile] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [mobileSessionsOpen, setMobileSessionsOpen] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const recognitionRef = useRef<any>(null);
  const autoCreateRef = useRef<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragCounterRef = useRef(0);
  const { toast } = useToast();

  const persona = prefs ? PERSONAS[prefs.persona] : PERSONAS.jarvis;

  const startVoiceInput = useCallback(async () => {
    if (isVoiceListening) {
      recognitionRef.current?.stop();
      return;
    }

    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      toast({ title: "미지원 브라우저", description: "Chrome 또는 Edge에서 음성 입력을 사용해 주세요.", variant: "destructive" });
      return;
    }

    // Pause wake-word listener FIRST so it doesn't fight us for the mic
    window.dispatchEvent(new Event("wake-word-pause"));

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: prefs?.micDeviceId ? { deviceId: { exact: prefs.micDeviceId } } : true
      });
      stream.getTracks().forEach(t => t.stop());
    } catch {
      window.dispatchEvent(new Event("wake-word-resume"));
      toast({ title: "마이크 권한 필요", description: "브라우저 주소창 왼쪽 자물쇠 아이콘 → 마이크 허용 후 다시 시도해 주세요.", variant: "destructive" });
      return;
    }

    // give Chrome a moment to release the recognizer
    await new Promise((r) => setTimeout(r, 200));

    const recognition = new SpeechRecognition();
    recognition.lang = "ko-KR";
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    recognitionRef.current = recognition;
    setIsVoiceListening(true);

    recognition.onresult = (event: any) => {
      let text = "";
      for (let i = 0; i < event.results.length; i++) {
        text += event.results[i][0].transcript;
      }
      setInput(text);
    };
    recognition.onend = () => {
      setIsVoiceListening(false);
      recognitionRef.current = null;
      // Resume wake-word listener
      window.dispatchEvent(new Event("wake-word-resume"));
    };
    recognition.onerror = (event: any) => {
      setIsVoiceListening(false);
      recognitionRef.current = null;
      window.dispatchEvent(new Event("wake-word-resume"));
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        toast({ title: "마이크 권한 거부됨", description: "브라우저 주소창 자물쇠 아이콘에서 마이크를 허용해 주세요.", variant: "destructive" });
      } else if (event.error !== "aborted" && event.error !== "no-speech") {
        toast({ title: "음성 인식 오류", description: event.error, variant: "destructive" });
      }
    };
    try {
      recognition.start();
    } catch (e: any) {
      setIsVoiceListening(false);
      recognitionRef.current = null;
      window.dispatchEvent(new Event("wake-word-resume"));
      toast({ title: "음성 인식 시작 실패", description: e?.message || "잠시 후 다시 시도해 주세요.", variant: "destructive" });
    }
  }, [isVoiceListening, prefs?.micDeviceId, toast]);

  // Auto select first conversation or create one (guarded — only one auto-create per page lifecycle)
  useEffect(() => {
    if (loadingConvos || !conversations) return;
    if (conversations.length > 0) {
      if (!activeId) setActiveId(conversations[0].id);
      autoCreateRef.current = false; // reset guard once any session exists
      return;
    }
    if (autoCreateRef.current) return;
    autoCreateRef.current = true;
    createConvo.mutate(
      { data: { title: "New Session" } },
      {
        onSuccess: (c) => {
          queryClient.invalidateQueries({ queryKey: getListConversationsQueryKey() });
          setActiveId(c.id);
        },
        onError: () => {
          autoCreateRef.current = false;
        },
      },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversations, loadingConvos, activeId]);

  // Scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [conversation?.messages, streamingDelta]);

  // Wake word events
  useEffect(() => {
    const handleWakeWord = async (e: any) => {
      const cmd: string = (e.detail?.command ?? "").trim();
      if (!activeId || isStreaming) return;

      const speak = async (text: string) => {
        try {
          if (!prefs?.ttsEnabled) {
            toast({ title: text });
            return;
          }
          const blob = await fetchTtsBlob(text, (prefs as any)?.voice || persona.voice);
          await playTtsBlob(blob, { speakerDeviceId: prefs.speakerDeviceId ?? null });
        } catch {}
      };

      if (cmd) {
        // First, check if the spoken command matches a user trigger/macro
        const triggers = buildTriggers(
          shortcuts?.map((s) => ({ trigger: s.trigger, url: s.url, label: s.label })),
          macros?.map((m) => ({ trigger: m.trigger, urls: m.urls, name: m.name })),
        );
        const matched = matchTrigger(cmd, triggers);
        if (matched) {
          matched.urls.forEach((url) => window.open(url, "_blank"));
          toast({
            title: matched.type === "macro" ? "매크로 실행 (음성)" : "단축어 실행 (음성)",
            description: `${matched.label} (${matched.urls.length}개)`,
          });
          try {
            if (prefs?.ttsEnabled) {
              const blob = await fetchTtsBlob(
                matched.type === "macro"
                  ? `${matched.label} 매크로를 실행합니다.`
                  : `${matched.label}을 엽니다.`,
                (prefs as any)?.voice || persona.voice,
              );
              await playTtsBlob(blob, { speakerDeviceId: prefs.speakerDeviceId ?? null });
            }
          } catch {}
          return;
        }

        // Built-in voice intents (tool nav, memo, time, youtube, news, weather)
        const intent = detectIntent(cmd);
        if (intent) {
          if (intent.type === "tool") {
            setLocation(`/tools/${intent.tool}`);
            await speak(`${intent.label} 화면으로 이동합니다.`);
            toast({ title: `${intent.label} 이동`, description: cmd });
            return;
          }
          if (intent.type === "note") {
            const note = addStoredNote(intent.content);
            await speak(`메모를 저장했습니다.`);
            toast({ title: "메모 저장됨", description: note.content });
            return;
          }
          if (intent.type === "time") {
            await speak(`현재 시간은 ${formatTimeNow()} 입니다.`);
            toast({ title: "현재 시간", description: formatTimeNow() });
            return;
          }
          if (intent.type === "date") {
            await speak(`오늘은 ${formatDateNow()} 입니다.`);
            toast({ title: "오늘 날짜", description: formatDateNow() });
            return;
          }
          if (intent.type === "youtube") {
            const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(intent.query)}`;
            window.open(url, "_blank");
            await speak(`유튜브에서 ${intent.query} 를 검색합니다.`);
            toast({ title: "유튜브 검색", description: intent.query });
            return;
          }
          if (intent.type === "news") {
            const url = `https://news.google.com/search?q=${encodeURIComponent(intent.query + " 뉴스")}&hl=ko`;
            window.open(url, "_blank");
            await speak(`${intent.query} 뉴스를 가져옵니다.`);
            toast({ title: "뉴스 검색", description: intent.query });
            // Also ask AI to summarize
            handleSend(`${intent.query} 뉴스를 한국어로 5줄 이내로 요약해줘. 출처가 불확실하면 그렇게 말해줘.`);
            return;
          }
          if (intent.type === "weather") {
            const loc = intent.location || "현재 위치";
            const url = `https://www.google.com/search?q=${encodeURIComponent(loc + " 날씨")}`;
            window.open(url, "_blank");
            await speak(`${loc} 날씨를 확인합니다.`);
            return;
          }
          if (intent.type === "open_search") {
            const url = `https://www.google.com/search?q=${encodeURIComponent(intent.query)}`;
            window.open(url, "_blank");
            await speak(`${intent.query} 검색합니다.`);
            return;
          }
        }

        // Wake word + command in one breath -> acknowledge briefly + send to AI
        try {
          if (prefs?.ttsEnabled) {
            const blob = await fetchTtsBlob("네", (prefs as any)?.voice || persona.voice);
            await playTtsBlob(blob, { speakerDeviceId: prefs.speakerDeviceId ?? null });
          }
        } catch {}
        handleSend(cmd);
      } else {
        // Wake word only -> say "네?" then auto-start mic for follow-up
        try {
          if (prefs?.ttsEnabled) {
            const blob = await fetchTtsBlob("네, 말씀하세요.", (prefs as any)?.voice || persona.voice);
            await playTtsBlob(blob, { speakerDeviceId: prefs.speakerDeviceId ?? null });
          } else {
            toast({ title: "네, 말씀하세요." });
          }
        } catch {}
        if (!isVoiceListening) startVoiceInput();
      }
    };
    window.addEventListener("wake-word-command", handleWakeWord);
    return () => window.removeEventListener("wake-word-command", handleWakeWord);
  }, [activeId, isStreaming, isVoiceListening, prefs?.ttsEnabled, prefs?.speakerDeviceId, persona.voice, startVoiceInput, toast, shortcuts, macros, setLocation]);

  // PTT hotkey events
  useEffect(() => {
    const onPttStart = () => { if (!isVoiceListening) startVoiceInput(); };
    const onPttEnd = () => { recognitionRef.current?.stop(); };
    const onMicToggle = () => startVoiceInput();
    const onNewSession = () => handleCreate();

    window.addEventListener("ptt-start", onPttStart);
    window.addEventListener("ptt-end", onPttEnd);
    window.addEventListener("hotkey-mic-toggle", onMicToggle);
    window.addEventListener("hotkey-new-session", onNewSession);
    return () => {
      window.removeEventListener("ptt-start", onPttStart);
      window.removeEventListener("ptt-end", onPttEnd);
      window.removeEventListener("hotkey-mic-toggle", onMicToggle);
      window.removeEventListener("hotkey-new-session", onNewSession);
    };
  }, [isVoiceListening, startVoiceInput]);

  // Clipboard detection on paste
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const text = e.clipboardData?.getData("text") ?? "";
      const type = detectClipboardType(text);
      if (type) {
        setClipboardHint({ type, value: text.trim() });
      }
    };
    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  }, []);

  const applyClipboardHint = () => {
    if (!clipboardHint) return;
    const prompt = `다음 ${clipboardHint.type}을 보안 관점에서 분석해줘:\n${clipboardHint.value}`;
    setInput(prompt);
    setClipboardHint(null);
  };

  const handleSend = async (text: string = input) => {
    if (!text.trim() || !activeId || isStreaming) return;

    // Calendar intent: strong matches (캘린더/일정/스케줄) auto-register and skip chat.
    const calIntent = detectCalendarIntent(text, prefs?.wakeWord);
    if (calIntent.confidence === "strong") {
      setInput("");
      try {
        const base = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
        const r = await fetch(`${base}/api/events/parse-nl`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: calIntent.cleanedText, nowIso: new Date().toISOString() }),
        });
        const j = await r.json().catch(() => ({} as any));
        if (r.ok && j.ok && j.title && j.startAt) {
          const cr = await fetch(`${base}/api/events`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              title: j.title,
              startAt: j.startAt,
              endAt: j.endAt ?? null,
              location: j.location ?? null,
              notes: j.notes ?? null,
              source: "nl",
            }),
          });
          if (cr.ok) {
            await queryClient.invalidateQueries({ queryKey: getListEventsQueryKey() });
            const when = new Intl.DateTimeFormat("ko-KR", {
              timeZone: "Asia/Seoul", month: "2-digit", day: "2-digit",
              hour: "2-digit", minute: "2-digit", hour12: false,
            }).format(new Date(j.startAt));
            toast({ title: "캘린더에 등록됨", description: `${j.title} — ${when}` });
            return;
          }
        }
        toast({
          title: "일정 해석 실패",
          description: "시간 정보가 부족합니다. /calendar에서 직접 등록해 주세요.",
          variant: "destructive",
        });
      } catch (err: any) {
        toast({
          title: "캘린더 등록 오류",
          description: err?.message ?? String(err),
          variant: "destructive",
        });
      }
      return;
    }

    setInput("");
    setIsStreaming(true);
    setStreamingDelta("");

    const tempUserMsg = {
      id: Date.now(), conversationId: activeId,
      role: "user" as const, content: text, createdAt: new Date().toISOString()
    };
    queryClient.setQueryData(getGetConversationQueryKey(activeId), (old: any) => {
      if (!old) return old;
      return { ...old, messages: [...old.messages, tempUserMsg] };
    });

    try {
      const finalMessage = await streamChat(
        activeId,
        text,
        (delta) => {
          setStreamingDelta(prev => prev + delta);
        },
        pinsAsContextLine() || undefined,
      );
      await queryClient.invalidateQueries({ queryKey: getGetConversationQueryKey(activeId) });
      if (prefs?.ttsEnabled && finalMessage?.content) {
        const blob = await fetchTtsBlob(finalMessage.content, (prefs as any)?.voice || persona.voice);
        await playTtsBlob(blob, { speakerDeviceId: prefs.speakerDeviceId ?? null });
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsStreaming(false);
      setStreamingDelta("");
    }
  };

  const fileKind = (f: File): "image" | "pdf" | "text" | "unsupported" => {
    if (f.type.startsWith("image/")) return "image";
    if (f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf")) return "pdf";
    if (f.type.startsWith("text/")) return "text";
    const ext = f.name.split(".").pop()?.toLowerCase() ?? "";
    if (["txt","log","md","json","yaml","yml","csv","tsv","conf","ini","env","xml","html","htm","py","js","ts","tsx","jsx","sh","ps1","bat","go","rs","java","kt","rb","php","c","cpp","h","sql","pcap","har"].includes(ext)) return "text";
    return "unsupported";
  };

  const handleFileSelect = (file: File | null | undefined) => {
    if (!file) return;
    const kind = fileKind(file);
    if (kind === "unsupported") {
      toast({ title: "지원하지 않는 형식", description: `${file.name} — 이미지/PDF/텍스트/로그만 분석 가능합니다.`, variant: "destructive" });
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast({ title: "파일이 너무 큽니다", description: "최대 10MB", variant: "destructive" });
      return;
    }
    setPendingFile(file);
  };

  const handleAnalyzeFile = async () => {
    if (!pendingFile || !activeId || isAnalyzingFile) return;
    const file = pendingFile;
    const question = input.trim();
    setPendingFile(null);
    setInput("");
    setIsAnalyzingFile(true);

    const userMsg = {
      id: Date.now(),
      conversationId: activeId,
      role: "user" as const,
      content: `📎 **${file.name}** 분석 요청${question ? `\n\n> ${question}` : ""}`,
      createdAt: new Date().toISOString(),
    };
    queryClient.setQueryData(getGetConversationQueryKey(activeId), (old: any) => {
      if (!old) return old;
      return { ...old, messages: [...old.messages, userMsg] };
    });

    try {
      const fd = new FormData();
      fd.append("file", file);
      if (question) fd.append("question", question);
      const resp = await fetch(`${import.meta.env.BASE_URL}api/files/analyze`, {
        method: "POST",
        body: fd,
      });
      if (!resp.ok) {
        const err = await resp.json().catch(() => ({ error: `HTTP ${resp.status}` }));
        throw new Error(err.error ?? `HTTP ${resp.status}`);
      }
      const data: {
        kind: string;
        filename: string;
        bytes: number;
        analysis: string;
        iocs: { ips: string[]; domains: string[]; urls: string[]; hashes: string[]; emails: string[]; cves: string[] };
      } = await resp.json();

      const iocLines: string[] = [];
      if (data.iocs.ips.length) iocLines.push(`- **IP**: \`${data.iocs.ips.slice(0, 8).join("`, `")}\``);
      if (data.iocs.domains.length) iocLines.push(`- **도메인**: \`${data.iocs.domains.slice(0, 8).join("`, `")}\``);
      if (data.iocs.urls.length) iocLines.push(`- **URL**: \`${data.iocs.urls.slice(0, 6).join("`, `")}\``);
      if (data.iocs.hashes.length) iocLines.push(`- **해시**: \`${data.iocs.hashes.slice(0, 5).join("`, `")}\``);
      if (data.iocs.cves.length) iocLines.push(`- **CVE**: \`${data.iocs.cves.slice(0, 8).join("`, `")}\``);
      if (data.iocs.emails.length) iocLines.push(`- **이메일**: \`${data.iocs.emails.slice(0, 5).join("`, `")}\``);

      const fullContent = `${data.analysis}${iocLines.length ? `\n\n---\n### 🔎 자동 추출 IOC\n${iocLines.join("\n")}` : ""}`;

      const assistantMsg = {
        id: Date.now() + 1,
        conversationId: activeId,
        role: "assistant" as const,
        content: fullContent,
        createdAt: new Date().toISOString(),
      };
      queryClient.setQueryData(getGetConversationQueryKey(activeId), (old: any) => {
        if (!old) return old;
        return { ...old, messages: [...old.messages, assistantMsg] };
      });
    } catch (e: any) {
      toast({
        title: "파일 분석 실패",
        description: e?.message ?? "잠시 후 다시 시도해 주세요.",
        variant: "destructive",
      });
      // Remove the optimistic user message on failure
      queryClient.setQueryData(getGetConversationQueryKey(activeId), (old: any) => {
        if (!old) return old;
        return { ...old, messages: old.messages.filter((m: any) => m.id !== userMsg.id) };
      });
    } finally {
      setIsAnalyzingFile(false);
    }
  };

  const handleCreate = () => {
    createConvo.mutate({ data: { title: "New Session" } }, {
      onSuccess: (c) => {
        queryClient.invalidateQueries({ queryKey: getListConversationsQueryKey() });
        setActiveId(c.id);
      }
    });
  };

  const handleDelete = (e: React.MouseEvent, id: number) => {
    e.stopPropagation();
    deleteConvo.mutate({ id }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListConversationsQueryKey() });
        if (activeId === id) setActiveId(null);
      }
    });
  };

  const handleExport = () => {
    if (!conversation) return;
    const msgs = conversation.messages.filter(m => m.role !== "system");
    const md = msgs.map(m => {
      const label = m.role === "user" ? "**분석가**" : `**${persona.id.toUpperCase()}**`;
      return `${label}: ${m.content}`;
    }).join("\n\n---\n\n");
    const title = conversation.title || "session";
    const date = new Date().toISOString().slice(0, 10);
    const blob = new Blob([`# ${title}\n*${date}*\n\n${md}`], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `${title.replace(/\s+/g, "_")}_${date}.md`;
    a.click(); URL.revokeObjectURL(url);
  };

  const handleSummarize = () => {
    if (!activeId) return;
    setSummaryText(null);
    summarize.mutate({ id: activeId }, {
      onSuccess: (r) => setSummaryText(r.summary),
      onError: () => toast({ title: "요약 실패", variant: "destructive" }),
    });
  };

  const handleReport = () => {
    if (!activeId) return;
    generateReport.mutate({ id: activeId }, {
      onSuccess: (r) => {
        const blob = new Blob([r.report], { type: "text/markdown" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url; a.download = `security_report_${new Date().toISOString().slice(0,10)}.md`;
        a.click(); URL.revokeObjectURL(url);
        toast({ title: "보안 보고서 생성 완료", description: "다운로드를 확인하세요." });
      },
      onError: () => toast({ title: "보고서 생성 실패", variant: "destructive" }),
    });
  };

  // Auto-close mobile sessions drawer when an active conversation is picked
  useEffect(() => { setMobileSessionsOpen(false); }, [activeId]);

  // Auto-close mobile drawer when viewport grows past the md breakpoint,
  // otherwise the SheetOverlay would linger on desktop and block clicks.
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(min-width: 768px)");
    const onChange = (e: MediaQueryListEvent) => { if (e.matches) setMobileSessionsOpen(false); };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const sessionsPanel = (
    <div className="w-full h-full bg-black/40 flex flex-col">
        <div className="hud-section-header flex justify-between items-center">
          <span>◆ 대화 세션 / SESSIONS</span>
          <button onClick={handleCreate} disabled={createConvo.isPending} className="p-1 hover:bg-primary/20 text-primary transition-colors border border-primary/30" title="새 세션 (Ctrl+N)">
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {loadingConvos ? (
            <div className="flex justify-center p-4"><RadarLoader /></div>
          ) : (
            conversations?.map(c => (
              <div
                key={c.id}
                onClick={() => { setActiveId(c.id); setMobileSessionsOpen(false); }}
                className={`group px-2.5 py-2 flex justify-between items-center cursor-pointer border-l-2 transition-all ${
                  activeId === c.id
                  ? "bg-primary/10 border-primary text-primary hud-glow"
                  : "bg-transparent border-transparent text-muted-foreground hover:bg-primary/5 hover:border-primary/40"
                }`}
              >
                <span className="text-xs truncate">{c.title || "New Session"}</span>
                <button onClick={(e) => handleDelete(e, c.id)} className="opacity-0 group-hover:opacity-100 p-1 hover:bg-destructive/20 text-destructive rounded flex-shrink-0">
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))
          )}
        </div>

        {/* Session actions */}
        {activeId && (
          <div className="p-2 border-t border-border space-y-1">
            <button
              onClick={handleSummarize}
              disabled={summarize.isPending}
              className="w-full flex items-center gap-1.5 px-2 py-1.5 text-xs text-muted-foreground hover:text-primary border border-transparent hover:border-primary/30 transition-colors"
              title="AI 요약"
            >
              <FileText className="w-3.5 h-3.5 flex-shrink-0" />
              {summarize.isPending ? "요약 중..." : "AI 요약"}
            </button>
            <button
              onClick={handleReport}
              disabled={generateReport.isPending}
              className="w-full flex items-center gap-1.5 px-2 py-1.5 text-xs text-muted-foreground hover:text-primary border border-transparent hover:border-primary/30 transition-colors"
              title="보안 보고서 생성"
            >
              <Download className="w-3.5 h-3.5 flex-shrink-0" />
              {generateReport.isPending ? "생성 중..." : "보안 보고서"}
            </button>
            <button
              onClick={handleExport}
              className="w-full flex items-center gap-1.5 px-2 py-1.5 text-xs text-muted-foreground hover:text-primary border border-transparent hover:border-primary/30 transition-colors"
              title="마크다운 내보내기"
            >
              <FileDown className="w-3.5 h-3.5 flex-shrink-0" />
              MD 내보내기
            </button>
          </div>
        )}
    </div>
  );

  return (
    <div className="flex h-full w-full">
      {/* Desktop sessions sidebar (md+) */}
      <aside className="hidden md:flex w-60 border-r border-border flex-shrink-0">
        {sessionsPanel}
      </aside>

      {/* Mobile sessions drawer (<md) */}
      <Sheet open={mobileSessionsOpen} onOpenChange={setMobileSessionsOpen}>
        <SheetContent side="left" className="w-72 max-w-[80vw] p-0 border-r border-border bg-sidebar md:hidden [&_.hud-section-header]:pr-12">
          <SheetTitle className="sr-only">대화 세션</SheetTitle>
          <SheetDescription className="sr-only">진행 중이거나 이전에 만든 대화 세션 목록</SheetDescription>
          {sessionsPanel}
        </SheetContent>
      </Sheet>

      {/* Main Chat Area */}
      <div className="flex-1 flex flex-col relative min-w-0">
        <audio ref={audioRef} className="hidden" />

        {/* Mobile-only sessions toggle (floating, top-left of chat area) */}
        <button
          type="button"
          onClick={() => setMobileSessionsOpen(true)}
          aria-label="세션 열기"
          className="md:hidden absolute top-2 left-2 z-30 flex items-center gap-1.5 px-2.5 py-1.5 border border-primary/40 bg-black/70 backdrop-blur-sm text-xs text-primary hover:bg-primary/10 transition-all hud-interactive"
        >
          <MessagesSquare className="w-3.5 h-3.5" />
          <span className="tracking-widest">세션</span>
        </button>

        {/* Summary overlay */}
        {summaryText && (
          <div className="absolute inset-x-0 top-0 z-10 m-4 p-4 border border-primary/40 bg-black/90 backdrop-blur-md shadow-lg shadow-primary/10">
            <div className="flex justify-between items-start mb-2">
              <span className="text-xs font-bold text-primary uppercase tracking-widest">AI 요약</span>
              <button onClick={() => setSummaryText(null)} className="text-muted-foreground hover:text-primary">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-foreground leading-relaxed">{summaryText}</p>
          </div>
        )}

        {/* Clipboard detection hint */}
        {clipboardHint && (
          <div className="absolute bottom-[130px] left-1/2 -translate-x-1/2 z-20 flex items-center gap-3 px-4 py-2 bg-amber-950/90 border border-amber-500/50 backdrop-blur-md shadow-lg">
            <span className="text-xs text-amber-300">
              <span className="font-bold">{clipboardHint.type}</span> 감지됨. 분석할까요?
            </span>
            <button onClick={applyClipboardHint} className="text-xs px-2 py-1 bg-amber-500/20 text-amber-300 border border-amber-500/40 hover:bg-amber-500/30 transition-colors">
              분석
            </button>
            <button onClick={() => setClipboardHint(null)} className="text-muted-foreground hover:text-primary">
              <X className="w-3 h-3" />
            </button>
          </div>
        )}

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {!activeId || (conversation && conversation.messages.filter(m => m.role !== "system").length === 0 && !isStreaming) ? (
            <Dashboard onCreateSession={handleCreate} />
          ) : loadingChat ? (
            <div className="flex h-full items-center justify-center"><RadarLoader /></div>
          ) : (
            <>
              {conversation?.messages.filter(m => m.role !== "system").map(m => (
                <div key={m.id} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                  <div className="flex items-center gap-2 mb-1">
                    <span className={`text-[10px] font-bold uppercase tracking-widest ${m.role === 'user' ? 'text-primary' : persona.color}`}>
                      {m.role === 'user' ? 'OPERATOR' : persona.id}
                    </span>
                    <span className="text-[10px] text-muted-foreground opacity-50">
                      {new Date(m.createdAt).toLocaleTimeString()}
                    </span>
                  </div>
                  <div className={`max-w-[85%] p-3 text-sm leading-relaxed border backdrop-blur-sm ${
                    m.role === 'user'
                    ? 'bg-primary/5 border-primary/20 text-foreground'
                    : 'bg-black/40 border-border text-foreground'
                  }`}>
                    {m.role === 'user' ? (
                      <span className="whitespace-pre-wrap">{m.content}</span>
                    ) : (
                      <ReactMarkdown
                        remarkPlugins={[remarkGfm]}
                        components={{
                          code({ children, className }) {
                            const isMultiline = String(children).includes("\n");
                            if (isMultiline) {
                              return <CodeBlock className={className}>{String(children).replace(/\n$/, "")}</CodeBlock>;
                            }
                            return <code className="bg-black/60 border border-border px-1 py-0.5 text-xs font-mono text-emerald-400 rounded">{children}</code>;
                          },
                          p({ children }) { return <p className="mb-2 last:mb-0 leading-relaxed">{children}</p>; },
                          ul({ children }) { return <ul className="list-disc list-inside space-y-1 mb-2">{children}</ul>; },
                          ol({ children }) { return <ol className="list-decimal list-inside space-y-1 mb-2">{children}</ol>; },
                          h1({ children }) { return <h1 className="text-base font-bold text-primary mb-2 mt-3 first:mt-0">{children}</h1>; },
                          h2({ children }) { return <h2 className="text-sm font-bold text-primary/80 mb-1.5 mt-2.5 first:mt-0">{children}</h2>; },
                          h3({ children }) { return <h3 className="text-sm font-semibold text-primary/70 mb-1 mt-2 first:mt-0">{children}</h3>; },
                          blockquote({ children }) { return <blockquote className="border-l-2 border-primary/40 pl-3 text-muted-foreground italic my-2">{children}</blockquote>; },
                          a({ href, children }) { return <a href={href} target="_blank" rel="noopener noreferrer" className="text-primary underline hover:text-primary/80">{children}</a>; },
                          strong({ children }) { return <strong className="font-bold text-foreground">{children}</strong>; },
                          table({ children }) { return <div className="overflow-x-auto my-2"><table className="w-full text-xs border-collapse border border-border">{children}</table></div>; },
                          th({ children }) { return <th className="border border-border px-2 py-1 bg-primary/10 text-primary font-bold text-left">{children}</th>; },
                          td({ children }) { return <td className="border border-border px-2 py-1">{children}</td>; },
                        }}
                      >
                        {m.content}
                      </ReactMarkdown>
                    )}
                  </div>
                </div>
              ))}

              {isStreaming && streamingDelta && (
                <div className="flex flex-col items-start">
                  <div className="flex items-center gap-2 mb-1">
                    <span className={`text-[10px] font-bold uppercase tracking-widest ${persona.color} hud-glow animate-pulse`}>
                      {persona.id} [수신 중...]
                    </span>
                  </div>
                  <div className="max-w-[85%] p-3 text-sm leading-relaxed border backdrop-blur-sm bg-black/40 border-primary/30 text-foreground">
                    <span className="whitespace-pre-wrap">{streamingDelta}</span>
                    <span className="inline-block w-2 h-4 ml-1 align-middle bg-primary animate-pulse" />
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </>
          )}
        </div>

        {/* Input Area */}
        <div
          className="px-4 pt-3 pb-3 bg-gradient-to-t from-black/80 via-black/60 to-transparent border-t border-primary/30 backdrop-blur-md relative"
          onDragEnter={(e) => {
            if (Array.from(e.dataTransfer.types ?? []).includes("Files")) {
              e.preventDefault();
              dragCounterRef.current += 1;
              setIsDragOver(true);
            }
          }}
          onDragLeave={() => {
            dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
            if (dragCounterRef.current === 0) setIsDragOver(false);
          }}
          onDragOver={(e) => {
            if (Array.from(e.dataTransfer.types ?? []).includes("Files")) {
              e.preventDefault();
              e.dataTransfer.dropEffect = "copy";
            }
          }}
          onDrop={(e) => {
            e.preventDefault();
            dragCounterRef.current = 0;
            setIsDragOver(false);
            const f = e.dataTransfer.files?.[0];
            if (f) handleFileSelect(f);
          }}
        >
          {/* Top accent line */}
          <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-primary/60 to-transparent" />

          {/* Drop overlay */}
          {isDragOver && (
            <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-primary/10 border-2 border-dashed border-primary backdrop-blur-md pointer-events-none">
              <Upload className="w-12 h-12 text-primary animate-pulse mb-2" />
              <div className="text-primary font-bold tracking-widest uppercase text-sm">파일을 놓으면 분석 시작</div>
              <div className="text-xs text-muted-foreground mt-1">이미지 / PDF / 텍스트·로그 (최대 10MB)</div>
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,application/pdf,.txt,.log,.md,.json,.yaml,.yml,.csv,.tsv,.conf,.ini,.env,.xml,.html,.htm,.py,.js,.ts,.tsx,.jsx,.sh,.ps1,.bat,.go,.rs,.java,.kt,.rb,.php,.c,.cpp,.h,.sql,.pcap,.har,text/*"
            className="hidden"
            onChange={(e) => {
              handleFileSelect(e.target.files?.[0]);
              e.target.value = "";
            }}
          />

          {isVoiceListening && (
            <div className="max-w-4xl mx-auto mb-2 flex items-center gap-2 text-xs text-primary animate-pulse">
              <Mic className="w-3.5 h-3.5" />
              <span className="tracking-widest uppercase">음성 수신 중... (Space 떼거나 마이크 클릭)</span>
            </div>
          )}

          {/* Pending file chip */}
          {pendingFile && (
            <div className="max-w-4xl mx-auto mb-2 flex items-center gap-2 px-3 py-2 border border-primary/40 bg-primary/5 text-xs">
              {pendingFile.type.startsWith("image/") ? (
                <ImageIcon className="w-4 h-4 text-primary flex-shrink-0" />
              ) : (
                <FileText className="w-4 h-4 text-primary flex-shrink-0" />
              )}
              <div className="flex-1 min-w-0">
                <div className="font-mono text-primary truncate">{pendingFile.name}</div>
                <div className="text-[10px] text-muted-foreground">
                  {(pendingFile.size / 1024).toFixed(1)} KB · {pendingFile.type || "unknown"} · 질문(선택)을 입력 후 분석 버튼
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPendingFile(null)}
                className="p-1 text-muted-foreground hover:text-rose-400"
                title="첨부 취소"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {isAnalyzingFile && (
            <div className="max-w-4xl mx-auto mb-2 flex items-center gap-2 text-xs text-primary animate-pulse">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span className="tracking-widest uppercase">파일 분석 중...</span>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (pendingFile) handleAnalyzeFile();
              else handleSend();
            }}
            className="relative max-w-4xl mx-auto flex items-end gap-2"
          >
            <button
              type="button"
              onClick={startVoiceInput}
              disabled={!activeId || isStreaming || isAnalyzingFile}
              title="마이크 (Ctrl+M 또는 Space PTT)"
              className={`p-3 border transition-all disabled:opacity-50 disabled:cursor-not-allowed flex-shrink-0 ${
                isVoiceListening
                  ? "bg-rose-500/30 border-rose-500 text-rose-400 animate-pulse"
                  : "bg-primary/10 border-primary/40 text-primary hover:bg-primary/25"
              }`}
            >
              {isVoiceListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={!activeId || isStreaming || isAnalyzingFile}
              title="파일 첨부 (이미지/PDF/로그) — 드래그&드롭도 가능"
              className="p-3 bg-primary/10 border border-primary/40 text-primary hover:bg-primary/25 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex-shrink-0"
            >
              <Paperclip className="w-5 h-5" />
            </button>
            <div className="flex-1 relative">
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    if (pendingFile) handleAnalyzeFile();
                    else handleSend();
                  }
                }}
                disabled={!activeId || isStreaming || isAnalyzingFile}
                placeholder={
                  pendingFile
                    ? "📎 분석 질문을 입력하거나 비워두고 전송 (Enter)"
                    : isVoiceListening
                      ? "음성 인식 중..."
                      : "▸ 명령어 입력... (Enter 전송 | Shift+Enter 줄바꿈 | 파일 드롭)"
                }
                className="w-full bg-black/60 border border-primary/40 text-foreground text-sm focus:ring-1 focus:ring-primary focus:border-primary focus:shadow-[0_0_20px_rgba(0,229,255,0.2)] block p-3 outline-none placeholder:text-muted-foreground/50 resize-none min-h-[48px] max-h-32 transition-shadow font-mono-numeric"
                rows={1}
              />
            </div>
            <button
              type="submit"
              disabled={
                isStreaming ||
                isAnalyzingFile ||
                !activeId ||
                (!pendingFile && !input.trim())
              }
              className={`p-3 border transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                pendingFile
                  ? "bg-amber-500/20 border-amber-500/60 text-amber-300 hover:bg-amber-500/30"
                  : "bg-primary/20 border-primary/50 text-primary hover:bg-primary/30"
              }`}
              title={pendingFile ? "파일 분석 시작" : "전송"}
            >
              {isAnalyzingFile ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
            </button>
          </form>
          <p className="max-w-4xl mx-auto text-[10px] text-muted-foreground/40 mt-1.5 text-center">
            Ctrl+K 커맨드바 &nbsp;|&nbsp; Ctrl+M 마이크 &nbsp;|&nbsp; Ctrl+N 새 세션 &nbsp;|&nbsp; Space PTT &nbsp;|&nbsp; 파일 드래그&드롭 분석
          </p>
        </div>
      </div>
    </div>
  );
}
