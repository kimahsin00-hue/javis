import { useEffect, useRef, useState, useCallback, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { fetchAuthMe } from "@/lib/auth";
import LoginPage from "@/pages/login";

type AuthState =
  | { status: "checking" }
  | { status: "anonymous" }
  | { status: "authenticated"; username: string | null };

interface AuthGateProps {
  children: ReactNode;
}

export function AuthGate({ children }: AuthGateProps) {
  const [state, setState] = useState<AuthState>({ status: "checking" });
  // Generation counter — every time we kick off a probe (mount, login,
  // logout, 401-from-elsewhere) we bump this. Late responses with a stale
  // generation are discarded so they can't revert state (e.g. an in-flight
  // probe completing AFTER the user clicks logout).
  const genRef = useRef(0);

  const probe = useCallback(async () => {
    const myGen = ++genRef.current;
    setState((prev) =>
      prev.status === "authenticated" ? prev : { status: "checking" },
    );
    try {
      const me = await fetchAuthMe();
      if (myGen !== genRef.current) return;
      if (!me.gated || me.authenticated) {
        setState({ status: "authenticated", username: me.username });
      } else {
        setState({ status: "anonymous" });
      }
    } catch {
      if (myGen !== genRef.current) return;
      setState({ status: "anonymous" });
    }
  }, []);

  useEffect(() => {
    void probe();
  }, [probe]);

  useEffect(() => {
    // Logout button (or anything else) can request the gate to drop straight
    // to the login screen without waiting for a probe round trip.
    const onLoggedOut = () => {
      genRef.current++; // invalidate any in-flight probe
      setState({ status: "anonymous" });
    };
    // Any 401 from a downstream API call should also drop us back to login
    // (e.g. session expired in another tab, server restart). Components can
    // dispatch this event when they observe a 401.
    const onUnauthorized = () => {
      genRef.current++;
      setState({ status: "anonymous" });
    };
    window.addEventListener("haean:logged-out", onLoggedOut);
    window.addEventListener("haean:unauthorized", onUnauthorized);
    return () => {
      window.removeEventListener("haean:logged-out", onLoggedOut);
      window.removeEventListener("haean:unauthorized", onUnauthorized);
    };
  }, []);

  if (state.status === "checking") {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-background text-foreground font-mono-numeric">
        <div className="flex flex-col items-center gap-3 text-primary/80">
          <Loader2 className="w-6 h-6 animate-spin" />
          <div className="text-[10px] tracking-[0.3em] uppercase text-muted-foreground/70">
            세션 확인 중
          </div>
        </div>
      </div>
    );
  }

  if (state.status === "anonymous") {
    return <LoginPage onLoginSuccess={() => void probe()} />;
  }

  return <>{children}</>;
}
