// Singleton TTS player with interrupt support. Replaces ad-hoc
// `new Audio(url); audio.play()` so a new utterance cancels any in-flight one.
import { setAudioOutput } from "./audio-devices";

let current: HTMLAudioElement | null = null;
let currentUrl: string | null = null;
const listeners = new Set<(playing: boolean) => void>();

function notify(playing: boolean) {
  for (const fn of listeners) {
    try {
      fn(playing);
    } catch {
      /* ignore */
    }
  }
}

export function onPlayingChange(fn: (playing: boolean) => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function isPlaying(): boolean {
  return current !== null && !current.paused && !current.ended;
}

export function stopTts(): void {
  if (current) {
    try {
      current.pause();
      current.src = "";
    } catch {
      /* ignore */
    }
    current = null;
  }
  if (currentUrl) {
    try {
      URL.revokeObjectURL(currentUrl);
    } catch {
      /* ignore */
    }
    currentUrl = null;
  }
  notify(false);
}

export async function playTtsBlob(
  blob: Blob,
  opts: { speakerDeviceId?: string | null } = {},
): Promise<void> {
  // Interrupt any current playback first.
  stopTts();
  const url = URL.createObjectURL(blob);
  currentUrl = url;
  const audio = new Audio(url);
  current = audio;
  const cleanup = () => {
    if (current === audio) {
      current = null;
    }
    if (currentUrl === url) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        /* ignore */
      }
      currentUrl = null;
    }
    notify(false);
  };
  audio.onended = cleanup;
  audio.onerror = cleanup;
  if (opts.speakerDeviceId) {
    await setAudioOutput(audio, opts.speakerDeviceId).catch(() => {});
  }
  notify(true);
  try {
    await audio.play();
  } catch {
    cleanup();
  }
}
