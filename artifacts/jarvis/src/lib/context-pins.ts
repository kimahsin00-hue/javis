const KEY = "zeze1.context-pins.v1";
const MAX = 20;

export interface ContextPin {
  id: string;
  label: string;
  value: string;
  createdAt: string;
}

export function loadPins(): ContextPin[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    // Re-apply caps on read so direct localStorage tampering can't bypass MAX/length limits.
    return parsed
      .filter(
        (p) =>
          p && typeof p.id === "string" && typeof p.label === "string" && typeof p.value === "string",
      )
      .slice(0, MAX)
      .map((p) => ({
        id: p.id,
        label: String(p.label).slice(0, 64),
        value: String(p.value).slice(0, 256),
        createdAt: typeof p.createdAt === "string" ? p.createdAt : new Date().toISOString(),
      }));
  } catch {
    return [];
  }
}

export function savePins(pins: ContextPin[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(pins.slice(0, MAX)));
  } catch {
    // ignore quota
  }
}

export function addPin(label: string, value: string): ContextPin[] {
  const pins = loadPins();
  const pin: ContextPin = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    label: label.trim().slice(0, 64),
    value: value.trim().slice(0, 256),
    createdAt: new Date().toISOString(),
  };
  if (!pin.label || !pin.value) return pins;
  const next = [pin, ...pins].slice(0, MAX);
  savePins(next);
  return next;
}

export function removePin(id: string): ContextPin[] {
  const next = loadPins().filter((p) => p.id !== id);
  savePins(next);
  return next;
}

export function pinsAsContextLine(): string {
  const pins = loadPins();
  if (pins.length === 0) return "";
  const lines = pins.map((p) => `- ${p.label}: ${p.value}`).join("\n");
  return `사용자가 핀해둔 컨텍스트:\n${lines}`;
}
