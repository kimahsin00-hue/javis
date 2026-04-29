import { useState, useEffect, useRef, useCallback } from "react";
import { useListConversations, useGetConversation, useCreateConversation, useDeleteConversation, getListConversationsQueryKey, getGetConversationQueryKey, useGetPrefs } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { streamChat } from "@/lib/chat-stream";
import { fetchTtsBlob } from "@/lib/tts";
import { setAudioOutput } from "@/lib/audio-devices";
import { RadarLoader } from "@/components/ui/radar-loader";
import { Send, Plus, Trash2, Mic, MicOff } from "lucide-react";
import { PERSONAS } from "@/lib/personas";
import { useToast } from "@/hooks/use-toast";

export default function HudPage() {
  const queryClient = useQueryClient();
  const { data: conversations, isLoading: loadingConvos } = useListConversations();
  const createConvo = useCreateConversation();
  const deleteConvo = useDeleteConversation();
  const { data: prefs } = useGetPrefs();

  const [activeId, setActiveId] = useState<number | null>(null);
  
  const { data: conversation, isLoading: loadingChat } = useGetConversation(activeId!, {
    query: { enabled: !!activeId, queryKey: getGetConversationQueryKey(activeId!) }
  });

  const [input, setInput] = useState("");
  const [streamingDelta, setStreamingDelta] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [isVoiceListening, setIsVoiceListening] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const { toast } = useToast();

  const persona = prefs ? PERSONAS[prefs.persona] : PERSONAS.jarvis;

  const startVoiceInput = useCallback(async () => {
    if (isVoiceListening) return;

    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      toast({ title: "미지원 브라우저", description: "Chrome 또는 Edge에서 음성 입력을 사용해 주세요.", variant: "destructive" });
      return;
    }

    // Request mic permission first so browser shows the popup
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: prefs?.micDeviceId ? { deviceId: { exact: prefs.micDeviceId } } : true
      });
      stream.getTracks().forEach(t => t.stop());
      // Notify layout to retry wake-word too
      window.dispatchEvent(new Event("mic-permission-granted"));
    } catch {
      toast({
        title: "마이크 권한 필요",
        description: "브라우저 주소창 왼쪽 자물쇠 아이콘 → 마이크 허용 후 다시 시도해 주세요.",
        variant: "destructive"
      });
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = "ko-KR";
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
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
    };

    recognition.onerror = (event: any) => {
      setIsVoiceListening(false);
      if (event.error !== "aborted" && event.error !== "no-speech") {
        toast({ title: "음성 인식 오류", description: event.error, variant: "destructive" });
      }
    };

    recognition.start();
  }, [isVoiceListening, prefs?.micDeviceId, toast]);

  // Auto select first conversation or create one
  useEffect(() => {
    if (!loadingConvos && conversations) {
      if (conversations.length > 0 && !activeId) {
        setActiveId(conversations[0].id);
      } else if (conversations.length === 0 && !createConvo.isPending) {
        createConvo.mutate({ data: { title: "New Session" } }, {
          onSuccess: (c) => {
            queryClient.invalidateQueries({ queryKey: getListConversationsQueryKey() });
            setActiveId(c.id);
          }
        });
      }
    }
  }, [conversations, loadingConvos, activeId, createConvo, queryClient]);

  // Scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [conversation?.messages, streamingDelta]);

  // Handle wake word events
  useEffect(() => {
    const handleWakeWord = (e: any) => {
      const cmd = e.detail.command;
      if (cmd && activeId && !isStreaming) {
        handleSend(cmd);
      }
    };
    window.addEventListener("wake-word-command", handleWakeWord);
    return () => window.removeEventListener("wake-word-command", handleWakeWord);
  }, [activeId, isStreaming]);

  const handleSend = async (text: string = input) => {
    if (!text.trim() || !activeId || isStreaming) return;
    
    setInput("");
    setIsStreaming(true);
    setStreamingDelta("");

    // Optimistically append user message
    const tempUserMsg = {
      id: Date.now(),
      conversationId: activeId,
      role: "user" as const,
      content: text,
      createdAt: new Date().toISOString()
    };
    
    queryClient.setQueryData(getGetConversationQueryKey(activeId), (old: any) => {
      if (!old) return old;
      return { ...old, messages: [...old.messages, tempUserMsg] };
    });

    try {
      const finalMessage = await streamChat(activeId, text, (delta) => {
        setStreamingDelta(prev => prev + delta);
      });

      // Stream complete, refetch to sync DB state
      await queryClient.invalidateQueries({ queryKey: getGetConversationQueryKey(activeId) });
      
      // Play TTS if enabled
      if (prefs?.ttsEnabled && finalMessage?.content) {
        const blob = await fetchTtsBlob(finalMessage.content, persona.voice);
        const url = URL.createObjectURL(blob);
        if (audioRef.current) {
          audioRef.current.src = url;
          if (prefs.speakerDeviceId) {
            await setAudioOutput(audioRef.current, prefs.speakerDeviceId);
          }
          audioRef.current.play();
        }
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsStreaming(false);
      setStreamingDelta("");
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

  return (
    <div className="flex h-full w-full">
      {/* Left Sidebar - Chat History */}
      <div className="w-64 border-r border-border bg-black/40 flex flex-col">
        <div className="p-3 border-b border-border flex justify-between items-center">
          <span className="text-sm font-bold text-primary uppercase tracking-widest">세션 기록 / SESSIONS</span>
          <button onClick={handleCreate} disabled={createConvo.isPending} className="p-1 hover:bg-primary/20 text-primary rounded transition-colors">
            <Plus className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {loadingConvos ? (
             <div className="flex justify-center p-4"><RadarLoader /></div>
          ) : (
             conversations?.map(c => (
               <div 
                 key={c.id} 
                 onClick={() => setActiveId(c.id)}
                 className={`group p-2 flex justify-between items-center cursor-pointer rounded border transition-colors ${
                   activeId === c.id 
                   ? "bg-primary/10 border-primary/40 text-primary hud-glow" 
                   : "bg-transparent border-transparent text-muted-foreground hover:bg-white/5"
                 }`}
               >
                 <span className="text-sm truncate">{c.title || "New Session"}</span>
                 <button onClick={(e) => handleDelete(e, c.id)} className="opacity-0 group-hover:opacity-100 p-1 hover:bg-destructive/20 text-destructive rounded">
                   <Trash2 className="w-3 h-3" />
                 </button>
               </div>
             ))
          )}
        </div>
      </div>

      {/* Main Chat Area */}
      <div className="flex-1 flex flex-col relative">
        <audio ref={audioRef} className="hidden" />
        
        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {!activeId ? (
            <div className="flex h-full items-center justify-center text-muted-foreground font-mono">
              [ 수신 대기 중 / AWAITING SIGNAL ]
            </div>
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
                  <div className={`max-w-[80%] p-3 text-sm leading-relaxed border backdrop-blur-sm ${
                    m.role === 'user' 
                    ? 'bg-primary/5 border-primary/20 text-foreground' 
                    : `bg-${persona.color.split('-')[1]}-500/5 border-${persona.color.split('-')[1]}-500/20 text-foreground`
                  }`}>
                    {m.content}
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
                  <div className={`max-w-[80%] p-3 text-sm leading-relaxed border backdrop-blur-sm bg-${persona.color.split('-')[1]}-500/5 border-${persona.color.split('-')[1]}-500/50 text-foreground shadow-[0_0_15px_rgba(0,229,255,0.1)]`}>
                    {streamingDelta}
                    <span className={`inline-block w-2 h-4 ml-1 align-middle bg-${persona.color.split('-')[1]}-500 animate-pulse`} />
                  </div>
                 </div>
              )}
              <div ref={messagesEndRef} />
            </>
          )}
        </div>

        {/* Input Area */}
        <div className="p-4 bg-black/60 border-t border-border backdrop-blur-md">
          {isVoiceListening && (
            <div className="max-w-4xl mx-auto mb-2 flex items-center gap-2 text-xs text-primary animate-pulse">
              <Mic className="w-3.5 h-3.5" />
              <span>듣는 중... 말씀하세요. 끝나면 자동으로 텍스트로 변환됩니다.</span>
            </div>
          )}
          <form onSubmit={(e) => { e.preventDefault(); handleSend(); }} className="relative max-w-4xl mx-auto flex items-end gap-2">
            <button
              type="button"
              onClick={startVoiceInput}
              disabled={!activeId || isStreaming}
              title="클릭해서 음성 입력"
              className={`p-3 border transition-all disabled:opacity-50 disabled:cursor-not-allowed flex-shrink-0 ${
                isVoiceListening
                  ? "bg-rose-500/30 border-rose-500 text-rose-400 animate-pulse"
                  : "bg-primary/10 border-primary/40 text-primary hover:bg-primary/25"
              }`}
            >
              {isVoiceListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>
            <div className="flex-1 relative">
              <textarea 
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                disabled={!activeId || isStreaming}
                placeholder={isVoiceListening ? "음성 인식 중..." : "명령어 입력... (Enter로 전송, 또는 왼쪽 마이크 클릭)"}
                className="w-full bg-black/40 border border-primary/30 text-foreground text-sm focus:ring-1 focus:ring-primary focus:border-primary block p-3 outline-none placeholder:text-muted-foreground/50 resize-none min-h-[44px] max-h-32"
                rows={1}
              />
            </div>
            <button 
              type="submit"
              disabled={!input.trim() || !activeId || isStreaming}
              className="p-3 bg-primary/20 text-primary border border-primary/50 hover:bg-primary/30 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Send className="w-5 h-5" />
            </button>
          </form>
          <p className="max-w-4xl mx-auto text-[10px] text-muted-foreground/40 mt-1.5 text-center">
            마이크 버튼 클릭 → 말하기 → 자동 변환 → Enter 전송 &nbsp;|&nbsp; 또는 "자비스 [명령]" 상시 호출 (환경설정에서 권한 허용 필요)
          </p>
        </div>
      </div>
    </div>
  );
}
