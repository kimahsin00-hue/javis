import { useState } from "react";
import { useGetPrefs, useUpdatePrefs, getGetPrefsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { RadarLoader } from "@/components/ui/radar-loader";
import { PERSONAS } from "@/lib/personas";

export default function SettingsPage() {
  const { data: prefs, isLoading } = useGetPrefs();
  const updatePrefs = useUpdatePrefs();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [wakeWord, setWakeWord] = useState(prefs?.wakeWord || "자비스");

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <RadarLoader />
      </div>
    );
  }

  const handleSave = (updates: Partial<NonNullable<typeof prefs>>) => {
    updatePrefs.mutate({ data: updates }, {
      onSuccess: (newPrefs) => {
        queryClient.setQueryData(getGetPrefsQueryKey(), newPrefs);
        toast({ title: "설정 저장됨", description: "환경설정이 성공적으로 업데이트되었습니다." });
      },
      onError: () => {
        toast({ title: "오류", description: "설정 저장에 실패했습니다.", variant: "destructive" });
      }
    });
  };

  return (
    <div className="p-6 h-full overflow-y-auto">
      <div className="max-w-3xl mx-auto space-y-8">
        <div>
          <h2 className="text-2xl font-bold text-primary uppercase tracking-widest hud-glow mb-2">환경설정 / Settings</h2>
          <div className="h-px w-full bg-gradient-to-r from-primary/50 to-transparent mb-6" />
        </div>

        <div className="space-y-6 bg-black/20 p-6 border border-border hud-border">
          
          {/* Persona */}
          <div>
            <label className="block text-sm font-medium text-muted-foreground mb-2">페르소나 (AI 인격)</label>
            <div className="grid grid-cols-3 gap-4">
              {Object.values(PERSONAS).map(p => (
                <button
                  key={p.id}
                  onClick={() => handleSave({ persona: p.id as any, voice: p.voice })}
                  className={`p-4 border rounded text-center transition-all ${
                    prefs?.persona === p.id 
                    ? `border-${p.color.split('-')[1]}-500 bg-${p.color.split('-')[1]}-500/10 ${p.color} hud-glow` 
                    : "border-border text-muted-foreground hover:border-primary/50"
                  }`}
                >
                  <div className="font-bold uppercase tracking-widest">{p.id}</div>
                  <div className="text-xs mt-1 opacity-80">{p.name}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Wake word */}
          <div>
            <label className="block text-sm font-medium text-muted-foreground mb-2">호출어 (Wake Word)</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={wakeWord}
                onChange={(e) => setWakeWord(e.target.value)}
                className="flex-1 bg-black/40 border border-border p-2 focus:border-primary focus:ring-1 focus:ring-primary outline-none"
              />
              <button
                onClick={() => handleSave({ wakeWord })}
                className="px-4 py-2 bg-primary/20 text-primary border border-primary/50 hover:bg-primary/30 transition-colors"
              >
                저장
              </button>
            </div>
            <p className="text-xs text-muted-foreground mt-1">이 단어를 말하면 AI가 입력을 대기합니다.</p>
          </div>

          {/* Toggles */}
          <div className="space-y-4 pt-4 border-t border-border">
            <label className="flex items-center gap-3 cursor-pointer group">
              <div className={`w-10 h-5 rounded-full relative transition-colors ${prefs?.ttsEnabled ? 'bg-primary' : 'bg-muted'}`}>
                <div className={`absolute top-0.5 left-0.5 w-4 h-4 bg-black rounded-full transition-transform ${prefs?.ttsEnabled ? 'translate-x-5' : 'translate-x-0'}`} />
              </div>
              <input
                type="checkbox"
                className="hidden"
                checked={prefs?.ttsEnabled}
                onChange={(e) => handleSave({ ttsEnabled: e.target.checked })}
              />
              <div>
                <div className="text-sm font-medium text-foreground group-hover:text-primary transition-colors">음성 답변 (TTS)</div>
                <div className="text-xs text-muted-foreground">AI 응답을 소리로 읽어줍니다.</div>
              </div>
            </label>

            <label className="flex items-center gap-3 cursor-pointer group">
              <div className={`w-10 h-5 rounded-full relative transition-colors ${prefs?.wakeListenEnabled ? 'bg-primary' : 'bg-muted'}`}>
                <div className={`absolute top-0.5 left-0.5 w-4 h-4 bg-black rounded-full transition-transform ${prefs?.wakeListenEnabled ? 'translate-x-5' : 'translate-x-0'}`} />
              </div>
              <input
                type="checkbox"
                className="hidden"
                checked={prefs?.wakeListenEnabled}
                onChange={(e) => handleSave({ wakeListenEnabled: e.target.checked })}
              />
              <div>
                <div className="text-sm font-medium text-foreground group-hover:text-primary transition-colors">상시 음성 대기</div>
                <div className="text-xs text-muted-foreground">호출어 감지를 위해 항상 마이크를 열어둡니다.</div>
              </div>
            </label>
          </div>

        </div>
      </div>
    </div>
  );
}
