import { useState, useEffect, useRef } from "react";
import {
  useGetPrefs,
  useUpdatePrefs,
  getGetPrefsQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { RadarLoader } from "@/components/ui/radar-loader";
import { PERSONAS } from "@/lib/personas";
import { ContextPinsCard } from "@/components/context-pins-card";
import {
  type AudioDevice,
  listAudioDevices,
  requestMicPermission,
  startMicLevelMonitor,
  type MicLevelMonitor,
  setAudioOutput,
  supportsSinkId,
} from "@/lib/audio-devices";
import { fetchTtsBlob } from "@/lib/tts";
import { playTtsBlob, stopTts } from "@/lib/tts-player";
import {
  pushSupported,
  subscribeToPush,
  unsubscribeFromPush,
  isCurrentlySubscribed,
  sendTestPush,
} from "@/lib/push-client";
import { Mic, Volume2, RefreshCcw, PlayCircle, ShieldCheck, ShieldAlert, BellRing, BellOff, Sparkles, Square } from "lucide-react";

const VOICE_OPTIONS: { id: string; label: string; hint: string }[] = [
  { id: "alloy",   label: "Alloy",   hint: "중립·차분" },
  { id: "echo",    label: "Echo",    hint: "남성·또렷함" },
  { id: "fable",   label: "Fable",   hint: "남성·서사적" },
  { id: "onyx",    label: "Onyx",    hint: "남성·깊은 톤" },
  { id: "nova",    label: "Nova",    hint: "여성·생기" },
  { id: "shimmer", label: "Shimmer", hint: "여성·부드러움" },
];

export default function SettingsPage() {
  const { data: prefs, isLoading } = useGetPrefs();
  const updatePrefs = useUpdatePrefs();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [wakeWord, setWakeWord] = useState(prefs?.wakeWord || "세이지");
  const [inputs, setInputs] = useState<AudioDevice[]>([]);
  const [outputs, setOutputs] = useState<AudioDevice[]>([]);
  const [permission, setPermission] = useState<"unknown" | "granted" | "denied">("unknown");
  const [micLevel, setMicLevel] = useState(0);
  const monitorRef = useRef<MicLevelMonitor | null>(null);
  const sinkIdSupported = supportsSinkId();

  const refreshDevices = async () => {
    const { inputs, outputs } = await listAudioDevices();
    setInputs(inputs);
    setOutputs(outputs);
    if (inputs.some((i) => i.label && !i.label.startsWith("마이크 "))) {
      setPermission("granted");
    }
  };

  useEffect(() => {
    refreshDevices();
    if (navigator.mediaDevices?.addEventListener) {
      navigator.mediaDevices.addEventListener("devicechange", refreshDevices);
      return () => navigator.mediaDevices.removeEventListener("devicechange", refreshDevices);
    }
    return undefined;
  }, []);

  // start mic monitor whenever permission granted + a mic is selected
  useEffect(() => {
    if (permission !== "granted") return;
    let cancelled = false;
    (async () => {
      try {
        if (monitorRef.current) {
          monitorRef.current.stop();
          monitorRef.current = null;
        }
        const monitor = await startMicLevelMonitor(
          prefs?.micDeviceId ?? null,
          (lvl) => {
            if (!cancelled) setMicLevel(lvl);
          },
          prefs?.micGain ?? 1,
        );
        if (cancelled) {
          monitor.stop();
        } else {
          monitorRef.current = monitor;
        }
      } catch (e: any) {
        toast({
          title: "마이크 모니터 오류",
          description: e?.message || "선택한 장치를 사용할 수 없습니다.",
          variant: "destructive",
        });
      }
    })();
    return () => {
      cancelled = true;
      if (monitorRef.current) {
        monitorRef.current.stop();
        monitorRef.current = null;
      }
      setMicLevel(0);
    };
  }, [permission, prefs?.micDeviceId, prefs?.micGain]);

  // ── Push state (must be declared before any early return to keep hook order stable) ──
  const [pushBusy, setPushBusy] = useState(false);
  const [pushOn, setPushOn] = useState(false);
  const [pushAvailable] = useState(() => pushSupported());
  useEffect(() => {
    void isCurrentlySubscribed().then(setPushOn);
  }, []);

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <RadarLoader />
      </div>
    );
  }

  const handleSave = (updates: Partial<NonNullable<typeof prefs>>) => {
    updatePrefs.mutate(
      { data: updates as any },
      {
        onSuccess: (newPrefs) => {
          queryClient.setQueryData(getGetPrefsQueryKey(), newPrefs);
          toast({ title: "설정 저장됨", description: "환경설정이 성공적으로 업데이트되었습니다." });
        },
        onError: () => {
          toast({ title: "오류", description: "설정 저장에 실패했습니다.", variant: "destructive" });
        },
      },
    );
  };

  const handleRequestPermission = async () => {
    const ok = await requestMicPermission();
    setPermission(ok ? "granted" : "denied");
    if (ok) {
      await refreshDevices();
      window.dispatchEvent(new Event("mic-permission-granted"));
      toast({ title: "마이크 권한 허용됨", description: "이제 음성 기능을 사용할 수 있습니다." });
    } else {
      toast({
        title: "마이크 권한 거부됨",
        description: "브라우저 주소창의 자물쇠 아이콘에서 권한을 허용해 주세요.",
        variant: "destructive",
      });
    }
  };

  const handleTestSpeaker = async () => {
    try {
      const persona = prefs ? PERSONAS[prefs.persona] : PERSONAS.jarvis;
      const voice = (prefs as any)?.voice || persona.voice;
      const blob = await fetchTtsBlob(
        `${persona.name} 음성 출력 테스트입니다. 정상적으로 들리시나요?`,
        voice,
      );
      await playTtsBlob(blob, { speakerDeviceId: prefs?.speakerDeviceId ?? null });
    } catch (e: any) {
      toast({
        title: "스피커 테스트 실패",
        description: e?.message || "오디오 재생에 실패했습니다.",
        variant: "destructive",
      });
    }
  };

  const handlePreviewVoice = async (voiceId: string) => {
    try {
      const blob = await fetchTtsBlob(
        "안녕하세요. 저는 해안 OS의 음성 어시스턴트입니다. 명령을 기다리겠습니다.",
        voiceId,
      );
      await playTtsBlob(blob, { speakerDeviceId: prefs?.speakerDeviceId ?? null });
    } catch (e: any) {
      toast({
        title: "미리듣기 실패",
        description: e?.message || "오디오 재생 실패",
        variant: "destructive",
      });
    }
  };

  const handleTogglePush = async () => {
    setPushBusy(true);
    try {
      if (pushOn) {
        await unsubscribeFromPush();
        setPushOn(false);
        toast({ title: "푸시 알림 해제됨" });
      } else {
        const r = await subscribeToPush();
        if (r.ok) {
          setPushOn(true);
          toast({ title: "푸시 알림 등록 완료", description: "이 디바이스로 알림이 전송됩니다." });
        } else {
          toast({
            title: "푸시 등록 실패",
            description: r.reason ?? "알 수 없는 오류",
            variant: "destructive",
          });
        }
      }
    } finally {
      setPushBusy(false);
    }
  };

  const handlePushTest = async () => {
    try {
      const r = await sendTestPush();
      toast({
        title: "테스트 알림 전송",
        description: `전송 ${r.sent}개 / 실패 ${r.failed}개`,
      });
    } catch (e: any) {
      toast({
        title: "테스트 알림 실패",
        description: e?.message || "서버 오류",
        variant: "destructive",
      });
    }
  };

  return (
    <div className="p-6 h-full overflow-y-auto">
      <div className="max-w-3xl mx-auto space-y-8">
        <div>
          <h2 className="text-2xl font-bold text-primary uppercase tracking-widest hud-glow mb-2">
            환경설정 / Settings
          </h2>
          <div className="h-px w-full bg-gradient-to-r from-primary/50 to-transparent mb-6" />
        </div>

        {/* AUDIO DEVICES */}
        <div className="space-y-6 bg-black/20 p-6 border border-border hud-border">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-lg font-bold text-primary uppercase tracking-wider">
                오디오 장치 / Audio Devices
              </h3>
              <p className="text-xs text-muted-foreground mt-1">
                마이크와 스피커를 디스코드처럼 직접 선택하고 테스트하세요.
              </p>
            </div>
            <button
              onClick={refreshDevices}
              className="flex items-center gap-2 px-3 py-1.5 text-xs border border-border hover:border-primary text-muted-foreground hover:text-primary transition-colors"
            >
              <RefreshCcw className="w-3.5 h-3.5" /> 새로고침
            </button>
          </div>

          {/* Permission status */}
          <div
            className={`flex items-center justify-between p-3 border ${
              permission === "granted"
                ? "border-emerald-500/40 bg-emerald-500/5"
                : permission === "denied"
                  ? "border-rose-500/40 bg-rose-500/5"
                  : "border-amber-500/40 bg-amber-500/5"
            }`}
          >
            <div className="flex items-center gap-3">
              {permission === "granted" ? (
                <ShieldCheck className="w-5 h-5 text-emerald-400" />
              ) : (
                <ShieldAlert className="w-5 h-5 text-amber-400" />
              )}
              <div>
                <div className="text-sm font-medium">
                  마이크 권한:{" "}
                  <span
                    className={
                      permission === "granted"
                        ? "text-emerald-400"
                        : permission === "denied"
                          ? "text-rose-400"
                          : "text-amber-400"
                    }
                  >
                    {permission === "granted" ? "허용됨" : permission === "denied" ? "거부됨" : "확인 필요"}
                  </span>
                </div>
                <div className="text-xs text-muted-foreground">
                  음성 기능을 사용하려면 마이크 권한이 필요합니다.
                </div>
              </div>
            </div>
            {permission !== "granted" && (
              <button
                onClick={handleRequestPermission}
                className="px-4 py-2 bg-primary/20 text-primary border border-primary/50 hover:bg-primary/30 transition-colors text-sm"
              >
                권한 요청
              </button>
            )}
          </div>

          {/* Mic select */}
          <div className="space-y-2">
            <label className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <Mic className="w-4 h-4" /> 입력 장치 (마이크)
            </label>
            <select
              value={prefs?.micDeviceId ?? ""}
              onChange={(e) => handleSave({ micDeviceId: e.target.value || (null as any) })}
              className="w-full bg-black/40 border border-border p-2 focus:border-primary focus:ring-1 focus:ring-primary outline-none text-sm"
            >
              <option value="">시스템 기본 장치</option>
              {inputs.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label}
                </option>
              ))}
            </select>

            {/* Mic level meter */}
            <div className="mt-2">
              <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                <span>입력 레벨</span>
                <span>{Math.round(micLevel * 100)}%</span>
              </div>
              <div className="h-3 w-full bg-black/60 border border-border overflow-hidden relative">
                <div
                  className={`h-full transition-all duration-75 ${
                    micLevel > 0.8
                      ? "bg-rose-500"
                      : micLevel > 0.5
                        ? "bg-amber-400"
                        : "bg-primary"
                  }`}
                  style={{ width: `${micLevel * 100}%` }}
                />
                {/* tick marks */}
                <div className="absolute inset-0 flex justify-between pointer-events-none">
                  {Array.from({ length: 11 }).map((_, i) => (
                    <div key={i} className="w-px h-full bg-black/30" />
                  ))}
                </div>
              </div>
              {permission !== "granted" && (
                <p className="text-xs text-amber-400/70 mt-1">
                  레벨 미터를 보려면 마이크 권한을 허용하세요.
                </p>
              )}
            </div>

            {/* Mic gain */}
            <div className="mt-3">
              <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                <span>입력 감도 (Gain)</span>
                <span>{((prefs?.micGain ?? 1) * 100).toFixed(0)}%</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={3}
                step={0.1}
                value={prefs?.micGain ?? 1}
                onChange={(e) => handleSave({ micGain: parseFloat(e.target.value) })}
                className="w-full accent-primary"
              />
            </div>
          </div>

          {/* Speaker select */}
          <div className="space-y-2 pt-4 border-t border-border">
            <label className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <Volume2 className="w-4 h-4" /> 출력 장치 (스피커)
            </label>
            {sinkIdSupported ? (
              <>
                <select
                  value={prefs?.speakerDeviceId ?? ""}
                  onChange={(e) => handleSave({ speakerDeviceId: e.target.value || (null as any) })}
                  className="w-full bg-black/40 border border-border p-2 focus:border-primary focus:ring-1 focus:ring-primary outline-none text-sm"
                >
                  <option value="">시스템 기본 장치</option>
                  {outputs.map((d) => (
                    <option key={d.deviceId} value={d.deviceId}>
                      {d.label}
                    </option>
                  ))}
                </select>
                <button
                  onClick={handleTestSpeaker}
                  className="mt-2 flex items-center gap-2 px-4 py-2 bg-primary/20 text-primary border border-primary/50 hover:bg-primary/30 transition-colors text-sm"
                >
                  <PlayCircle className="w-4 h-4" /> 스피커 테스트 재생
                </button>
              </>
            ) : (
              <div className="text-xs text-amber-400/80 p-3 border border-amber-500/40 bg-amber-500/5">
                이 브라우저는 스피커 장치 선택을 지원하지 않습니다 (Safari/Firefox). Chrome/Edge에서 사용해 주세요.
                기본 시스템 출력으로 재생됩니다.
                <button
                  onClick={handleTestSpeaker}
                  className="mt-2 ml-0 flex items-center gap-2 px-3 py-1.5 bg-amber-500/20 text-amber-400 border border-amber-500/50 hover:bg-amber-500/30 transition-colors text-xs"
                >
                  <PlayCircle className="w-3.5 h-3.5" /> 테스트 재생
                </button>
              </div>
            )}
          </div>
        </div>

        {/* GENERAL */}
        <div className="space-y-6 bg-black/20 p-6 border border-border hud-border">
          {/* Persona */}
          <div>
            <label className="block text-sm font-medium text-muted-foreground mb-2">
              페르소나 (AI 인격)
            </label>
            <div className="grid grid-cols-3 gap-4">
              {Object.values(PERSONAS).map((p) => (
                <button
                  key={p.id}
                  onClick={() => handleSave({ persona: p.id as any, voice: p.voice })}
                  className={`p-4 border rounded text-center transition-all ${
                    prefs?.persona === p.id
                      ? `border-${p.color.split("-")[1]}-500 bg-${p.color.split("-")[1]}-500/10 ${p.color} hud-glow`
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
            <label className="block text-sm font-medium text-muted-foreground mb-2">
              호출어 (Wake Word)
            </label>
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
            <p className="text-xs text-muted-foreground mt-1">
              이 단어를 말하면 AI가 입력을 대기합니다.
            </p>
          </div>

          {/* Toggles */}
          <div className="space-y-4 pt-4 border-t border-border">
            <label className="flex items-center gap-3 cursor-pointer group">
              <div
                className={`w-10 h-5 rounded-full relative transition-colors ${prefs?.ttsEnabled ? "bg-primary" : "bg-muted"}`}
              >
                <div
                  className={`absolute top-0.5 left-0.5 w-4 h-4 bg-black rounded-full transition-transform ${prefs?.ttsEnabled ? "translate-x-5" : "translate-x-0"}`}
                />
              </div>
              <input
                type="checkbox"
                className="hidden"
                checked={prefs?.ttsEnabled}
                onChange={(e) => handleSave({ ttsEnabled: e.target.checked })}
              />
              <div>
                <div className="text-sm font-medium text-foreground group-hover:text-primary transition-colors">
                  음성 답변 (TTS)
                </div>
                <div className="text-xs text-muted-foreground">AI 응답을 소리로 읽어줍니다.</div>
              </div>
            </label>

            <label className="flex items-center gap-3 cursor-pointer group">
              <div
                className={`w-10 h-5 rounded-full relative transition-colors ${prefs?.wakeListenEnabled ? "bg-primary" : "bg-muted"}`}
              >
                <div
                  className={`absolute top-0.5 left-0.5 w-4 h-4 bg-black rounded-full transition-transform ${prefs?.wakeListenEnabled ? "translate-x-5" : "translate-x-0"}`}
                />
              </div>
              <input
                type="checkbox"
                className="hidden"
                checked={prefs?.wakeListenEnabled}
                onChange={(e) => handleSave({ wakeListenEnabled: e.target.checked })}
              />
              <div>
                <div className="text-sm font-medium text-foreground group-hover:text-primary transition-colors">
                  상시 음성 대기
                </div>
                <div className="text-xs text-muted-foreground">
                  호출어 감지를 위해 항상 마이크를 열어둡니다.
                </div>
              </div>
            </label>
          </div>
        </div>

        {/* VOICE SELECT */}
        <div className="space-y-4 bg-black/20 p-6 border border-border hud-border">
          <div>
            <h3 className="text-lg font-bold text-primary uppercase tracking-wider">
              음성 선택 / Voice
            </h3>
            <p className="text-xs text-muted-foreground mt-1">
              페르소나 기본 음성을 덮어씁니다. 미리듣기로 확인하세요. 새 음성은 즉시 다음 응답부터 적용됩니다.
            </p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {VOICE_OPTIONS.map((v) => {
              const personaKey = (prefs?.persona ?? "jarvis") as keyof typeof PERSONAS;
              const personaVoice = PERSONAS[personaKey]?.voice;
              const active = ((prefs as any)?.voice ?? personaVoice) === v.id;
              return (
                <div
                  key={v.id}
                  className={`p-3 border ${
                    active
                      ? "border-primary bg-primary/10 hud-glow"
                      : "border-border hover:border-primary/50"
                  } transition-colors`}
                >
                  <button
                    onClick={() => handleSave({ voice: v.id } as any)}
                    className="w-full text-left"
                  >
                    <div className="text-sm font-bold uppercase tracking-wider text-foreground">
                      {v.label}
                    </div>
                    <div className="text-[11px] text-muted-foreground mt-0.5">{v.hint}</div>
                  </button>
                  <button
                    onClick={() => void handlePreviewVoice(v.id)}
                    className="mt-2 w-full inline-flex items-center justify-center gap-1 text-[11px] px-2 py-1 border border-border hover:border-primary text-muted-foreground hover:text-primary"
                  >
                    <Sparkles className="w-3 h-3" /> 미리듣기
                  </button>
                </div>
              );
            })}
          </div>
          <button
            onClick={() => stopTts()}
            className="inline-flex items-center gap-2 px-3 py-1.5 text-xs uppercase tracking-wider border border-rose-500/40 text-rose-300 hover:bg-rose-500/10"
          >
            <Square className="w-3 h-3" /> 재생 즉시 중단
          </button>
        </div>

        {/* PUSH NOTIFICATIONS */}
        <div className="space-y-4 bg-black/20 p-6 border border-border hud-border">
          <div>
            <h3 className="text-lg font-bold text-primary uppercase tracking-wider">
              푸시 알림 / Web Push
            </h3>
            <p className="text-xs text-muted-foreground mt-1">
              브라우저가 닫혀 있어도 워치리스트 매칭, 일정 등 중요 이벤트를 디바이스로 직접 받습니다.
              여러 디바이스를 동시에 등록할 수 있습니다.
            </p>
          </div>

          {!pushAvailable ? (
            <div className="text-xs text-amber-400/80 p-3 border border-amber-500/40 bg-amber-500/5">
              이 브라우저는 웹 푸시를 지원하지 않습니다. (iOS Safari는 PWA로 홈화면 추가 후 사용 가능)
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={handleTogglePush}
                disabled={pushBusy}
                className={`inline-flex items-center gap-2 px-4 py-2 text-sm border transition-colors disabled:opacity-50 ${
                  pushOn
                    ? "border-rose-500/50 text-rose-300 hover:bg-rose-500/10"
                    : "border-primary/50 text-primary hover:bg-primary/10"
                }`}
              >
                {pushOn ? <BellOff className="w-4 h-4" /> : <BellRing className="w-4 h-4" />}
                {pushOn ? "이 디바이스 해제" : "이 디바이스 등록"}
              </button>
              <button
                onClick={handlePushTest}
                disabled={pushBusy}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm border border-amber-500/50 text-amber-300 hover:bg-amber-500/10 disabled:opacity-50"
              >
                <Sparkles className="w-4 h-4" /> 테스트 알림 보내기
              </button>
              <span className="text-[11px] text-muted-foreground">
                상태:{" "}
                <span className={pushOn ? "text-emerald-400" : "text-muted-foreground"}>
                  {pushOn ? "등록됨" : "미등록"}
                </span>
              </span>
            </div>
          )}
        </div>

        <ContextPinsCard />
      </div>
    </div>
  );
}
