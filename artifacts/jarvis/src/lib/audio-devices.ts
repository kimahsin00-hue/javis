export interface AudioDevice {
  deviceId: string;
  label: string;
  kind: "audioinput" | "audiooutput";
}

export async function requestMicPermission(): Promise<boolean> {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((t) => t.stop());
    return true;
  } catch (err) {
    console.error("Mic permission denied:", err);
    return false;
  }
}

export async function listAudioDevices(): Promise<{
  inputs: AudioDevice[];
  outputs: AudioDevice[];
}> {
  if (!navigator.mediaDevices?.enumerateDevices) {
    return { inputs: [], outputs: [] };
  }
  const devices = await navigator.mediaDevices.enumerateDevices();
  const inputs: AudioDevice[] = [];
  const outputs: AudioDevice[] = [];
  for (const d of devices) {
    if (d.kind === "audioinput") {
      inputs.push({
        deviceId: d.deviceId,
        label: d.label || `마이크 ${inputs.length + 1}`,
        kind: "audioinput",
      });
    } else if (d.kind === "audiooutput") {
      outputs.push({
        deviceId: d.deviceId,
        label: d.label || `스피커 ${outputs.length + 1}`,
        kind: "audiooutput",
      });
    }
  }
  return { inputs, outputs };
}

export function supportsSinkId(): boolean {
  const audio = document.createElement("audio") as HTMLAudioElement & {
    setSinkId?: (id: string) => Promise<void>;
  };
  return typeof audio.setSinkId === "function";
}

export async function setAudioOutput(
  audio: HTMLAudioElement,
  deviceId: string | null,
): Promise<void> {
  if (!deviceId) return;
  const el = audio as HTMLAudioElement & {
    setSinkId?: (id: string) => Promise<void>;
  };
  if (typeof el.setSinkId === "function") {
    try {
      await el.setSinkId(deviceId);
    } catch (err) {
      console.warn("setSinkId failed:", err);
    }
  }
}

export type MicLevelCallback = (level: number) => void;

export interface MicLevelMonitor {
  stop: () => void;
}

export async function startMicLevelMonitor(
  deviceId: string | null,
  onLevel: MicLevelCallback,
  gain: number = 1,
): Promise<MicLevelMonitor> {
  const constraints: MediaStreamConstraints = {
    audio: deviceId ? { deviceId: { exact: deviceId } } : true,
  };
  const stream = await navigator.mediaDevices.getUserMedia(constraints);
  const ctx = new (window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext)();
  const source = ctx.createMediaStreamSource(stream);
  const gainNode = ctx.createGain();
  gainNode.gain.value = gain;
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 256;
  source.connect(gainNode);
  gainNode.connect(analyser);
  const data = new Uint8Array(analyser.frequencyBinCount);

  let raf = 0;
  let stopped = false;
  const tick = () => {
    if (stopped) return;
    analyser.getByteTimeDomainData(data);
    let sum = 0;
    for (let i = 0; i < data.length; i++) {
      const v = (data[i] - 128) / 128;
      sum += v * v;
    }
    const rms = Math.sqrt(sum / data.length);
    onLevel(Math.min(1, rms * 3));
    raf = requestAnimationFrame(tick);
  };
  tick();

  return {
    stop: () => {
      stopped = true;
      cancelAnimationFrame(raf);
      stream.getTracks().forEach((t) => t.stop());
      ctx.close();
    },
  };
}
