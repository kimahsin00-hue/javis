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
    if (
      !("webkitSpeechRecognition" in window) &&
      !("SpeechRecognition" in window)
    ) {
      setError("음성 인식을 지원하지 않는 브라우저입니다.");
      return;
    }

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

    recognition.onresult = (event: any) => {
      let currentTranscript = "";
      for (let i = event.resultIndex; i < event.results.length; ++i) {
        if (event.results[i].isFinal) {
          const text = event.results[i][0].transcript.trim();
          if (text.includes(wakeWord)) {
            const command = text.split(wakeWord)[1]?.trim();
            if (command) {
              onWakeWordDetected(command);
            }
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
    }
  }, [wakeWord, onWakeWordDetected, micDeviceId]);

  useEffect(() => {
    return () => {
      stopListening();
    };
  }, [stopListening]);

  return {
    isListening,
    transcript,
    error,
    permissionGranted,
    startListening,
    stopListening,
  };
}
