import { useEffect, useRef, useState } from "react";
import { Lock, ShieldCheck, Loader2 } from "lucide-react";
import nisEmblem from "@/assets/nis-emblem.png";
import { loginOperator } from "@/lib/auth";

interface LoginPageProps {
  onLoginSuccess: () => void;
}

export default function LoginPage({ onLoginSuccess }: LoginPageProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const userRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    userRef.current?.focus();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!username || !password) {
      setError("사용자명과 비밀번호를 입력하세요.");
      return;
    }
    setBusy(true);
    const r = await loginOperator(username.trim(), password);
    setBusy(false);
    if (r.ok) {
      onLoginSuccess();
    } else {
      setError(r.error || "로그인 실패");
      setPassword("");
    }
  };

  return (
    <div className="min-h-screen w-full bg-background text-foreground font-mono-numeric crt-flicker flex items-center justify-center px-4 relative overflow-hidden">
      {/* Page-wide classification banner so the login feels like the rest of the OS */}
      <div className="absolute top-0 inset-x-0 h-5 px-4 flex items-center justify-between text-[9px] tracking-[0.3em] uppercase border-b border-primary/25 bg-primary/[0.06] text-primary/85 font-bold whitespace-nowrap">
        <span className="flex items-center gap-2">
          <span className="text-secondary">//</span>
          <span>비공개</span>
          <span className="text-muted-foreground/60">·</span>
          <span>FOR INTERNAL USE</span>
          <span className="text-secondary">//</span>
        </span>
        <span className="hidden md:flex items-center gap-2 text-muted-foreground/70">
          <span>HAEAN.NIS.LOCAL</span>
          <span className="text-muted-foreground/40">·</span>
          <span className="text-primary/80">TLP:GREEN</span>
          <span className="text-muted-foreground/40">·</span>
          <span>OPERATOR LOGIN</span>
        </span>
      </div>

      <div className="hud-scanline pointer-events-none" />

      <div className="w-full max-w-md relative z-10">
        {/* NIS emblem + agency identity */}
        <div className="flex flex-col items-center mb-6">
          <div className="relative mb-3">
            <img
              src={nisEmblem}
              alt="국가정보원 휘장"
              className="h-24 w-auto opacity-95"
              style={{ filter: "drop-shadow(0 0 12px rgba(201,169,110,0.35))" }}
            />
          </div>
          <div className="text-[10px] tracking-[0.4em] text-primary/85 font-bold uppercase">
            국가정보원
          </div>
          <div className="text-[8px] tracking-[0.35em] text-muted-foreground/70 uppercase mt-0.5">
            National Intelligence Service
          </div>
        </div>

        {/* HAEAN OS title */}
        <div className="text-center mb-6">
          <h1 className="text-3xl font-bold tracking-[0.25em] text-primary hud-glow-strong uppercase">
            HAEAN<span className="text-secondary">::</span>OS
          </h1>
          <div className="text-[10px] tracking-[0.3em] text-muted-foreground/60 mt-1 uppercase">
            海眼 · NIS Operator HUD · v1.7
          </div>
        </div>

        {/* Login card */}
        <form
          onSubmit={handleSubmit}
          className="border border-primary/30 bg-card/60 backdrop-blur-md p-6 space-y-4 hud-glow-strong relative"
        >
          <div className="absolute -top-2 left-4 px-2 bg-background text-[9px] tracking-[0.3em] text-primary/80 font-bold uppercase">
            ▸ Operator Authentication
          </div>

          <div className="flex items-center gap-2 text-[11px] tracking-widest text-muted-foreground/80 uppercase">
            <ShieldCheck className="w-3.5 h-3.5 text-primary/80" />
            <span>인가된 운영자만 진입 가능합니다.</span>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="op-user"
              className="block text-[10px] tracking-[0.25em] uppercase text-muted-foreground"
            >
              사용자명 / Operator ID
            </label>
            <input
              id="op-user"
              ref={userRef}
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full bg-muted/20 border border-border focus:border-primary/60 focus:outline-none px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 tracking-wide transition-colors"
              placeholder="operator"
              disabled={busy}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="op-pass"
              className="block text-[10px] tracking-[0.25em] uppercase text-muted-foreground"
            >
              비밀번호 / Passphrase
            </label>
            <input
              id="op-pass"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-muted/20 border border-border focus:border-primary/60 focus:outline-none px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 tracking-wide transition-colors font-mono"
              placeholder="••••••••••"
              disabled={busy}
            />
          </div>

          {error && (
            <div className="border border-destructive/40 bg-destructive/10 text-destructive text-[11px] px-3 py-2 tracking-wide">
              ⚠ {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full flex items-center justify-center gap-2 bg-primary/15 hover:bg-primary/25 disabled:opacity-50 disabled:cursor-not-allowed border border-primary/50 text-primary tracking-[0.25em] uppercase font-bold text-xs py-2.5 transition-all hud-glow"
          >
            {busy ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                인증 중...
              </>
            ) : (
              <>
                <Lock className="w-3.5 h-3.5" />
                진입 / Sign In
              </>
            )}
          </button>

          <div className="text-center text-[9px] tracking-[0.25em] text-muted-foreground/50 uppercase pt-1">
            세션은 30일간 유지됩니다
          </div>
        </form>

        {/* Footer */}
        <div className="text-center text-[9px] tracking-[0.3em] text-muted-foreground/40 mt-4 uppercase">
          © HAEAN OS · 海眼 · INTERNAL USE ONLY
        </div>
      </div>
    </div>
  );
}
