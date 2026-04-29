import { useState, forwardRef, useMemo } from "react";
import { Search } from "lucide-react";
import {
  useQuickResolve,
  useListShortcuts,
  useListMacros,
} from "@workspace/api-client-react";
import { useLocation } from "wouter";
import { useToast } from "@/hooks/use-toast";

export const CommandBar = forwardRef<HTMLInputElement>((_, ref) => {
  const [query, setQuery] = useState("");
  const resolve = useQuickResolve();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { data: shortcuts } = useListShortcuts();
  const { data: macros } = useListMacros();

  const triggers = useMemo(() => {
    const list: { trigger: string; type: "shortcut" | "macro"; urls: string[]; label: string }[] = [];
    (shortcuts ?? []).forEach((s) =>
      list.push({ trigger: s.trigger, type: "shortcut", urls: [s.url], label: s.label })
    );
    (macros ?? []).forEach((m) =>
      list.push({ trigger: m.trigger, type: "macro", urls: m.urls, label: m.name })
    );
    return list.sort((a, b) => b.trigger.length - a.trigger.length);
  }, [shortcuts, macros]);

  const matchTrigger = (text: string) => {
    const t = text.trim().toLowerCase();
    if (!t) return null;
    // 1) exact match wins
    const exact = triggers.find(
      (tg) => tg.trigger.trim().toLowerCase() === t,
    );
    if (exact) return exact;
    // 2) word-boundary match: trigger appears as a separate word/token
    //    (Korean often lacks spaces, so also accept start-of-string + space-after)
    const tokens = t.split(/\s+/);
    const tokenMatch = triggers.find((tg) => {
      const trig = tg.trigger.trim().toLowerCase();
      if (!trig || trig.length < 2) return false;
      return tokens.includes(trig) || tokens[0] === trig;
    });
    return tokenMatch ?? null;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;

    const matched = matchTrigger(query);
    if (matched) {
      matched.urls.forEach((url) => window.open(url, "_blank"));
      toast({
        title: matched.type === "macro" ? "매크로 실행" : "단축어 실행",
        description: `${matched.label} (${matched.urls.length}개)`,
      });
      setQuery("");
      return;
    }

    resolve.mutate({ data: { text: query } }, {
      onSuccess: (result) => {
        setQuery("");
        const { action } = result;

        switch (action.type) {
          case "open_url":
          case "open_urls":
            if (action.urls && action.urls.length > 0) {
              action.urls.forEach(url => window.open(url, "_blank"));
            }
            break;
          case "search":
            if (action.query) {
              window.open(`https://google.com/search?q=${encodeURIComponent(action.query)}`, "_blank");
            }
            break;
          case "security_tool":
            if (action.tool) {
              const qs = action.target ? `?target=${encodeURIComponent(action.target)}` : "";
              setLocation(`/tools/${action.tool}${qs}`);
            } else {
              setLocation("/tools");
            }
            break;
          case "none":
          default:
            toast({
              title: "명령을 이해하지 못했습니다",
              description: result.message || "다른 표현으로 다시 시도해 주세요.",
            });
            break;
        }
      },
      onError: () => {
        toast({
          title: "명령 처리 실패",
          description: "잠시 후 다시 시도해 주세요.",
          variant: "destructive",
        });
      },
    });
  };

  return (
    <form onSubmit={handleSubmit} className="relative w-full max-w-2xl group">
      <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none">
        <Search className={`w-5 h-5 ${resolve.isPending ? 'text-amber-500 animate-pulse' : 'text-primary/50 group-focus-within:text-primary transition-colors'}`} />
      </div>
      <input
        ref={ref}
        data-cmdbar
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="빠른 실행: 트리거, 매크로 이름, 또는 자연어 명령..."
        className="w-full bg-black/40 border border-primary/20 text-foreground text-sm rounded-none focus:ring-1 focus:ring-primary focus:border-primary block pl-10 p-2.5 outline-none placeholder:text-muted-foreground/50 transition-all"
        disabled={resolve.isPending}
      />
      {resolve.isPending && (
        <div className="absolute inset-y-0 right-0 flex items-center pr-3">
          <div className="w-2 h-2 bg-amber-500 rounded-full animate-ping"></div>
        </div>
      )}
    </form>
  );
});

CommandBar.displayName = "CommandBar";
