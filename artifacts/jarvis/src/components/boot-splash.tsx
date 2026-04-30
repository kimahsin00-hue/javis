import { useEffect, useState } from "react";

const SESSION_KEY = "haean.boot.shown.v1";
const DURATION_MS = 1500;

const BOOT_LINES = [
  "[ HAEAN OS // 海眼 ]",
  "NIS OPERATOR HUD · INITIALIZING…",
  "> mounting persona kernel … OK",
  "> linking voice/tts pipeline … OK",
  "> fetching watchlist + IOC index … OK",
  "> opening secure channel /api … OK",
  "> SAGE 대기 중. (호출어: \"세이지\")",
];

export function BootSplash() {
  const [visible, setVisible] = useState(() => {
    try {
      // Allow bypass via ?nosplash=1 (handy for tests / direct deep links).
      const sp = new URLSearchParams(window.location.search);
      if (sp.get("nosplash") === "1") return false;
      return sessionStorage.getItem(SESSION_KEY) !== "1";
    } catch {
      return true;
    }
  });
  const [fading, setFading] = useState(false);

  useEffect(() => {
    if (!visible) return;
    try {
      sessionStorage.setItem(SESSION_KEY, "1");
    } catch {
      /* private mode */
    }
    const fadeT = setTimeout(() => setFading(true), DURATION_MS);
    const hideT = setTimeout(() => setVisible(false), DURATION_MS + 350);
    const skip = (e: KeyboardEvent | MouseEvent) => {
      if ("key" in e && e.key !== "Escape" && e.key !== "Enter" && e.key !== " ")
        return;
      setFading(true);
      setTimeout(() => setVisible(false), 200);
    };
    window.addEventListener("keydown", skip);
    window.addEventListener("click", skip);
    return () => {
      clearTimeout(fadeT);
      clearTimeout(hideT);
      window.removeEventListener("keydown", skip);
      window.removeEventListener("click", skip);
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      role="status"
      aria-label="HAEAN OS boot"
      className={`fixed inset-0 z-[10000] flex items-center justify-center bg-black transition-opacity duration-300 ${
        fading ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
      data-testid="boot-splash"
    >
      <div
        className="absolute inset-0 pointer-events-none opacity-[0.07]"
        style={{
          backgroundImage:
            "repeating-linear-gradient(0deg, rgba(0,255,200,0.5) 0px, rgba(0,255,200,0.5) 1px, transparent 1px, transparent 3px)",
        }}
      />
      <div className="relative font-mono text-amber-300/90 text-sm sm:text-base text-center px-6">
        <div className="text-amber-300 font-bold tracking-[0.4em] text-2xl sm:text-3xl mb-6 hud-glow">
          HAEAN · OS
        </div>
        <div className="space-y-1 text-left max-w-[90vw] sm:max-w-md mx-auto">
          {BOOT_LINES.map((line, i) => (
            <div
              key={i}
              className="opacity-0 animate-[fadeIn_0.2s_ease-out_forwards]"
              style={{ animationDelay: `${i * 120}ms` }}
            >
              {line}
            </div>
          ))}
        </div>
        <div className="mt-6 text-[10px] uppercase tracking-widest text-amber-300/50">
          press any key to skip
        </div>
      </div>
      <style>{`
        @keyframes fadeIn { to { opacity: 1; } }
      `}</style>
    </div>
  );
}
