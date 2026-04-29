import { useState, forwardRef } from "react";
import { Search } from "lucide-react";
import { useQuickResolve } from "@workspace/api-client-react";
import { useLocation } from "wouter";

export const CommandBar = forwardRef<HTMLInputElement>((_, ref) => {
  const [query, setQuery] = useState("");
  const resolve = useQuickResolve();
  const [, setLocation] = useLocation();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;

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
            // Do nothing
            break;
        }
      }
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
        placeholder="빠른 실행: '스캔 구글', '매크로 시작', '위험도 분석' 등 입력..."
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
