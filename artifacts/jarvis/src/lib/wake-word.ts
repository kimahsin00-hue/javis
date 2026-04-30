import { useEffect, useRef, useState, useCallback } from "react";

declare global {
  interface Window {
    SpeechRecognition: any;
    webkitSpeechRecognition: any;
  }
}

interface UseWakeWordResult {
  isListening: boolean;
  transcript: string;
  error: string | null;
  permissionGranted: boolean;
  startListening: () => Promise<void>;
  stopListening: () => void;
}

export function useWakeWord(
  wakeWord: string,
  onWakeWordDetected: (transcript: string) => void,
  micDeviceId?: string | null,
): UseWakeWordResult {
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [permissionGranted, setPermissionGranted] = useState(false);
  const recognitionRef = useRef<any>(null);
  const shouldRestartRef = useRef(false);
  const isStartingRef = useRef(false);
  const pauseDepthRef = useRef(0);

  const stopListening = useCallback(() => {
    shouldRestartRef.current = false;
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
      recognitionRef.current = null;
    }
    setIsListening(false);
  }, []);

  const startListening = useCallback(async () => {
    // re-entry guard: don't start if already starting or active
    if (isStartingRef.current || recognitionRef.current) return;
    // don't start if currently paused by another component
    if (pauseDepthRef.current > 0) return;
    if (
      !("webkitSpeechRecognition" in window) &&
      !("SpeechRecognition" in window)
    ) {
      setError("음성 인식을 지원하지 않는 브라우저입니다.");
      return;
    }
    isStartingRef.current = true;

    try {
      const constraints: MediaStreamConstraints = {
        audio: micDeviceId ? { deviceId: { exact: micDeviceId } } : true,
      };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      stream.getTracks().forEach((t) => t.stop());
      setPermissionGranted(true);
    } catch (e: any) {
      setError(`마이크 권한이 필요합니다: ${e?.message || "거부됨"}`);
      setPermissionGranted(false);
      isStartingRef.current = false;
      return;
    }

    // double-check pause state after async permission step
    if (pauseDepthRef.current > 0) {
      isStartingRef.current = false;
      return;
    }

    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    const recognition = new SpeechRecognition();
    recognitionRef.current = recognition;
    shouldRestartRef.current = true;

    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = "ko-KR";

    recognition.onstart = () => {
      setIsListening(true);
      setError(null);
    };

    // Build a fuzzy regex that matches the wake word and common
    // mis-recognitions for SAGE/HANBIT/AEGIS-K + legacy 자비스 variants.
    const escapeRe = (s: string) =>
      s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const variants = [
      wakeWord,
      // SAGE / 세이지
      "세이지", "쎄이지", "새이지", "Sage", "sage", "SAGE",
      // HANBIT / 한빛
      "한빛", "한빚", "한빝", "Hanbit", "hanbit", "HANBIT",
      // AEGIS-K / 이지스
      "이지스", "이지즈", "Aegis", "aegis", "AEGIS",
      // legacy
      "자비스", "자비쓰", "자비수", "저비스", "자뷔스", "차비스", "Jarvis", "jarvis",
    ];
    const wakePattern = new RegExp(
      `(${variants.map(escapeRe).join("|")})`,
      "i",
    );

    recognition.onresult = (event: any) => {
      let currentTranscript = "";
      for (let i = event.resultIndex; i < event.results.length; ++i) {
        if (event.results[i].isFinal) {
          const text = event.results[i][0].transcript.trim();
          const m = text.match(wakePattern);
          if (m) {
            // command is whatever comes after the matched wake word
            const idx = (m.index ?? 0) + m[0].length;
            const command = text.slice(idx).trim();
            // Emit even when command is empty so UI can acknowledge & start mic
            onWakeWordDetected(command);
          }
        } else {
          currentTranscript += event.results[i][0].transcript;
        }
      }
      setTranscript(currentTranscript);
    };

    recognition.onerror = (event: any) => {
      console.error("Speech recognition error", event.error);
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        setError("마이크 권한이 거부되었습니다. 환경설정에서 권한을 허용해 주세요.");
        setPermissionGranted(false);
        shouldRestartRef.current = false;
      } else if (event.error !== "no-speech" && event.error !== "aborted") {
        setError(`음성 인식 오류: ${event.error}`);
      }
    };

    recognition.onend = () => {
      setIsListening(false);
      if (shouldRestartRef.current) {
        try {
          recognition.start();
        } catch {}
      }
    };

    try {
      recognition.start();
    } catch (e) {
      console.error("Failed to start recognition", e);
      recognitionRef.current = null;
      shouldRestartRef.current = false;
    } finally {
      isStartingRef.current = false;
    }
  }, [wakeWord, onWakeWordDetected, micDeviceId]);

  useEffect(() => {
    return () => {
      stopListening();
    };
  }, [stopListening]);

  // External pause/resume (e.g. when main console takes over the mic).
  // Uses a depth counter so nested pauses are paired correctly with resumes.
  useEffect(() => {
    const wasActiveStackRef = { current: [] as boolean[] };
    const onPause = () => {
      pauseDepthRef.current += 1;
      const wasActive = !!recognitionRef.current || shouldRestartRef.current;
      wasActiveStackRef.current.push(wasActive);
      if (recognitionRef.current) {
        shouldRestartRef.current = false;
        try {
          recognitionRef.current.stop();
        } catch {}
        recognitionRef.current = null;
        setIsListening(false);
      }
    };
    const onResume = () => {
      if (pauseDepthRef.current > 0) {
        pauseDepthRef.current -= 1;
      }
      const wasActive = wasActiveStackRef.current.pop() ?? false;
      // only restart when fully unpaused and the listener was previously active
      if (pauseDepthRef.current === 0 && wasActive) {
        startListening();
      }
    };
    window.addEventListener("wake-word-pause", onPause);
    window.addEventListener("wake-word-resume", onResume);
    return () => {
      window.removeEventListener("wake-word-pause", onPause);
      window.removeEventListener("wake-word-resume", onResume);
    };
  }, [startListening]);

  return {
    isListening,
    transcript,
    error,
    permissionGranted,
    startListening,
    stopListening,
  };
}
