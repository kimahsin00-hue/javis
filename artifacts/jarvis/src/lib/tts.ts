import { setAudioOutput } from "./audio-devices";

export async function fetchTtsBlob(text: string, voice?: string): Promise<Blob> {
  const response = await fetch("/api/tts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, voice }),
  });
  if (!response.ok) {
    throw new Error(`TTS error: ${response.statusText}`);
  }
  return response.blob();
}

export async function speak(
  text: string,
  voice?: string,
  speakerDeviceId?: string | null,
): Promise<void> {
  const blob = await fetchTtsBlob(text, voice);
  const url = URL.createObjectURL(blob);
  const audio = new Audio(url);
  if (speakerDeviceId) {
    await setAudioOutput(audio, speakerDeviceId);
  }
  await new Promise<void>((resolve, reject) => {
    audio.onended = () => {
      URL.revokeObjectURL(url);
      resolve();
    };
    audio.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Audio playback failed"));
    };
    audio.play().catch(reject);
  });
}
