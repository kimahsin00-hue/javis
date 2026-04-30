import { useState } from "react";
import { useLocation } from "wouter";
import { 
  useScanUrl, useCheckPassword, useGeneratePassword, 
  useAnalyzePhishing, useComputeHash, useEncodeText, 
  useSearchCve, useCheckBreach, getCheckBreachQueryKey, getSearchCveQueryKey,
  useLookupIp, useLookupDns, useCheckSsl,
} from "@workspace/api-client-react";
import { Shield, Key, Search, FileText, Hash, Braces, AlertTriangle, Globe, Server, Lock, KeyRound, Send, FileJson, Regex, GitCompare, Wrench } from "lucide-react";
import { RadarLoader } from "@/components/ui/radar-loader";
import { recordToolUse } from "@/lib/usage-stats";
import { JwtTool, HttpTool, JsonTool, RegexTool, DiffTool } from "@/components/dev-tools";
import { ResponsiveSidePanel } from "@/components/responsive-side-panel";

type ToolType =
  | "url" | "phishing" | "password" | "hash" | "encode"
  | "cve" | "breach" | "ip" | "dns" | "ssl"
  | "jwt" | "http" | "json" | "regex" | "diff";

export default function ToolsPage() {
  const [location, setLocation] = useLocation();
  const searchParams = new URLSearchParams(window.location.search);
  const activeToolFromUrl = location.split("/")[2] as ToolType | undefined;
  const initialTarget = searchParams.get("target") || "";

  const activeTool: ToolType = activeToolFromUrl || "url";

  return (
    <div className="flex h-full w-full">
      <ResponsiveSidePanel
        desktopWidth="w-56"
        toggleLabel="도구"
        toggleIcon={<Wrench className="w-3.5 h-3.5" />}
        drawerTitle="분석 도구"
        drawerDescription="URL/IP/해시 분석, 암호화, 취약점, 개발자 유틸 도구 카테고리"
      >
        {(closeMobile) => (
          <div className="flex flex-col p-2">
            <div className="text-[9px] font-bold text-muted-foreground/50 uppercase px-3 py-2 tracking-widest">분석 도구</div>
            <ToolNavItem id="url" label="URL 스캔" icon={<Search className="w-4 h-4" />} active={activeTool === "url"} onAfterNav={closeMobile} />
            <ToolNavItem id="phishing" label="피싱 분석" icon={<FileText className="w-4 h-4" />} active={activeTool === "phishing"} onAfterNav={closeMobile} />
            <ToolNavItem id="ip" label="IP 조회" icon={<Globe className="w-4 h-4" />} active={activeTool === "ip"} onAfterNav={closeMobile} />
            <ToolNavItem id="dns" label="DNS 조회" icon={<Server className="w-4 h-4" />} active={activeTool === "dns"} onAfterNav={closeMobile} />
            <ToolNavItem id="ssl" label="SSL 인증서" icon={<Lock className="w-4 h-4" />} active={activeTool === "ssl"} onAfterNav={closeMobile} />
            <div className="text-[9px] font-bold text-muted-foreground/50 uppercase px-3 py-2 mt-2 tracking-widest">암호화 도구</div>
            <ToolNavItem id="password" label="비밀번호" icon={<Key className="w-4 h-4" />} active={activeTool === "password"} onAfterNav={closeMobile} />
            <ToolNavItem id="hash" label="해시 연산" icon={<Hash className="w-4 h-4" />} active={activeTool === "hash"} onAfterNav={closeMobile} />
            <ToolNavItem id="encode" label="인코딩" icon={<Braces className="w-4 h-4" />} active={activeTool === "encode"} onAfterNav={closeMobile} />
            <div className="text-[9px] font-bold text-muted-foreground/50 uppercase px-3 py-2 mt-2 tracking-widest">취약점</div>
            <ToolNavItem id="cve" label="CVE 검색" icon={<Shield className="w-4 h-4" />} active={activeTool === "cve"} onAfterNav={closeMobile} />
            <ToolNavItem id="breach" label="유출 확인" icon={<AlertTriangle className="w-4 h-4" />} active={activeTool === "breach"} onAfterNav={closeMobile} />
            <div className="text-[9px] font-bold text-muted-foreground/50 uppercase px-3 py-2 mt-2 tracking-widest">개발자 유틸</div>
            <ToolNavItem id="jwt" label="JWT 디코더" icon={<KeyRound className="w-4 h-4" />} active={activeTool === "jwt"} onAfterNav={closeMobile} />
            <ToolNavItem id="http" label="HTTP 변환기" icon={<Send className="w-4 h-4" />} active={activeTool === "http"} onAfterNav={closeMobile} />
            <ToolNavItem id="json" label="JSON 도구" icon={<FileJson className="w-4 h-4" />} active={activeTool === "json"} onAfterNav={closeMobile} />
            <ToolNavItem id="regex" label="정규식 테스터" icon={<Regex className="w-4 h-4" />} active={activeTool === "regex"} onAfterNav={closeMobile} />
            <ToolNavItem id="diff" label="Diff 비교" icon={<GitCompare className="w-4 h-4" />} active={activeTool === "diff"} onAfterNav={closeMobile} />
          </div>
        )}
      </ResponsiveSidePanel>

      {/* Main Content */}
      <div className="flex-1 p-4 md:p-6 pt-12 md:pt-6 overflow-y-auto min-w-0">
        <div className="max-w-4xl mx-auto hud-border bg-black/20 p-6 min-h-[500px]">
          {activeTool === "url" && <UrlScanTool initialTarget={initialTarget} />}
          {activeTool === "phishing" && <PhishingTool initialTarget={initialTarget} />}
          {activeTool === "ip" && <IpTool initialTarget={initialTarget} />}
          {activeTool === "dns" && <DnsTool initialTarget={initialTarget} />}
          {activeTool === "ssl" && <SslTool initialTarget={initialTarget} />}
          {activeTool === "password" && <PasswordTool />}
          {activeTool === "hash" && <HashTool initialTarget={initialTarget} />}
          {activeTool === "encode" && <EncodeTool initialTarget={initialTarget} />}
          {activeTool === "cve" && <CveTool initialTarget={initialTarget} />}
          {activeTool === "breach" && <BreachTool initialTarget={initialTarget} />}
          {activeTool === "jwt" && <JwtTool />}
          {activeTool === "http" && <HttpTool />}
          {activeTool === "json" && <JsonTool />}
          {activeTool === "regex" && <RegexTool />}
          {activeTool === "diff" && <DiffTool />}
        </div>
      </div>
    </div>
  );
}

function ToolNavItem({ id, label, icon, active, onAfterNav }: { id: string, label: string, icon: React.ReactNode, active: boolean, onAfterNav?: () => void }) {
  const [, setLocation] = useLocation();
  return (
    <button 
      onClick={() => { setLocation(`/tools/${id}`); onAfterNav?.(); }}
      className={`flex items-center gap-3 px-3 py-3 rounded text-sm text-left transition-colors border ${
        active 
        ? "bg-primary/10 border-primary/30 text-primary hud-glow" 
        : "border-transparent text-muted-foreground hover:bg-white/5 hover:text-foreground"
      }`}
    >
      {icon}
      <span className="font-medium">{label}</span>
    </button>
  );
}


// Sub-components for each tool

function UrlScanTool({ initialTarget }: { initialTarget: string }) {
  const [url, setUrl] = useState(initialTarget);
  const scan = useScanUrl();

  const handleScan = (e: React.FormEvent) => {
    e.preventDefault();
    if (url) { recordToolUse("URL 스캔"); scan.mutate({ data: { url } }); }
  };

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold text-primary uppercase">URL 스캔 / URL SCANNER</h2>
      <form onSubmit={handleScan} className="flex gap-2">
        <input required type="url" value={url} onChange={e => setUrl(e.target.value)} placeholder="https://example.com" className="flex-1 bg-black/40 border border-border p-3 outline-none focus:border-primary" />
        <button disabled={scan.isPending} className="px-6 bg-primary/20 text-primary border border-primary/50 hover:bg-primary/30">스캔</button>
      </form>
      
      {scan.isPending && <div className="py-10 flex justify-center"><RadarLoader /></div>}
      
      {scan.isSuccess && scan.data && (
        <div className="space-y-4 animate-in fade-in zoom-in-95">
          <div className={`p-4 border ${scan.data.verdict === 'dangerous' ? 'border-destructive bg-destructive/10 text-destructive' : scan.data.verdict === 'suspicious' ? 'border-amber-500 bg-amber-500/10 text-amber-500' : 'border-emerald-500 bg-emerald-500/10 text-emerald-500'}`}>
            <div className="text-sm opacity-80 uppercase tracking-widest">결과 판정 / VERDICT</div>
            <div className="text-3xl font-bold uppercase mt-1">{scan.data.verdict}</div>
            <div className="mt-2 text-sm">{scan.data.summary}</div>
          </div>
          
          <div className="grid grid-cols-2 gap-4">
            <div className="border border-border p-3">
              <div className="text-xs text-muted-foreground mb-1">도메인</div>
              <div className="font-mono text-sm">{scan.data.host}</div>
            </div>
            <div className="border border-border p-3">
              <div className="text-xs text-muted-foreground mb-1">위험도 스코어</div>
              <div className="font-mono text-sm">{scan.data.score} / 100</div>
            </div>
          </div>

          {scan.data.risks.length > 0 && (
            <div className="border border-border p-4">
              <h3 className="text-sm font-bold text-primary mb-3">탐지된 위험 요소</h3>
              <ul className="space-y-2">
                {scan.data.risks.map((r, i) => (
                  <li key={i} className="flex gap-3 text-sm">
                    <span className="text-amber-500 font-bold">[{r.level}]</span>
                    <span className="text-muted-foreground">{r.label}: {r.detail}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function PasswordTool() {
  const [pwd, setPwd] = useState("");
  const check = useCheckPassword();
  const gen = useGeneratePassword();

  const handleCheck = () => {
    if (pwd) { recordToolUse("비밀번호 점검"); check.mutate({ data: { password: pwd } }); }
  };

  const handleGen = () => {
    recordToolUse("비밀번호 생성");
    gen.mutate({ data: { length: 16, useSymbols: true, useNumbers: true, useUppercase: true, useLowercase: true } }, {
      onSuccess: (res) => {
        setPwd(res.password);
        check.mutate({ data: { password: res.password } });
      }
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-xl font-bold text-primary uppercase">비밀번호 강도 / PASSWORD CHECK</h2>
        <button onClick={handleGen} className="text-xs px-3 py-1 border border-primary text-primary hover:bg-primary/20">자동 생성</button>
      </div>
      
      <div className="flex gap-2">
        <input type="text" value={pwd} onChange={e => setPwd(e.target.value)} placeholder="비밀번호 입력..." className="flex-1 bg-black/40 border border-border p-3 font-mono outline-none focus:border-primary" />
        <button onClick={handleCheck} disabled={check.isPending || !pwd} className="px-6 bg-primary/20 text-primary border border-primary/50 hover:bg-primary/30 disabled:opacity-50">분석</button>
      </div>

      {check.isPending && <div className="py-10 flex justify-center"><RadarLoader /></div>}

      {check.isSuccess && check.data && (
        <div className="space-y-4 animate-in fade-in">
          <div className="flex items-end gap-4 p-4 border border-border bg-black/40">
            <div>
              <div className="text-xs text-muted-foreground">강도 스코어</div>
              <div className={`text-4xl font-bold ${check.data.score >= 3 ? 'text-emerald-500' : check.data.score === 2 ? 'text-amber-500' : 'text-destructive'}`}>
                {check.data.score} <span className="text-xl opacity-50">/ 4</span>
              </div>
            </div>
            <div className="pb-1 text-lg font-bold uppercase">{check.data.label}</div>
          </div>
          
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div className="border border-border p-3">
              <span className="text-muted-foreground block mb-1">엔트로피</span>
              <span className="font-mono text-primary">{check.data.entropyBits.toFixed(1)} bits</span>
            </div>
            <div className="border border-border p-3">
              <span className="text-muted-foreground block mb-1">예상 크랙 시간</span>
              <span className="font-mono text-amber-500">{check.data.crackTime}</span>
            </div>
          </div>

          {check.data.suggestions.length > 0 && (
            <div className="p-4 border border-border">
              <h3 className="text-sm font-bold text-amber-500 mb-2">개선 제안</h3>
              <ul className="list-disc pl-5 space-y-1 text-sm text-muted-foreground">
                {check.data.suggestions.map((s, i) => <li key={i}>{s}</li>)}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function PhishingTool({ initialTarget }: { initialTarget: string }) {
  const [text, setText] = useState(initialTarget);
  const analyze = useAnalyzePhishing();

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold text-primary uppercase">피싱 텍스트 분석 / PHISHING ANALYZER</h2>
      
      <textarea value={text} onChange={e => setText(e.target.value)} placeholder="이메일이나 메시지 본문 붙여넣기..." className="w-full h-40 bg-black/40 border border-border p-3 text-sm outline-none focus:border-primary resize-none" />
      
      <button onClick={() => { recordToolUse("피싱 분석"); analyze.mutate({ data: { text }}); }} disabled={analyze.isPending || !text} className="w-full py-3 bg-primary/20 text-primary border border-primary/50 hover:bg-primary/30 disabled:opacity-50">분석 실행</button>

      {analyze.isPending && <div className="py-10 flex justify-center"><RadarLoader /></div>}

      {analyze.isSuccess && analyze.data && (
         <div className="space-y-4 animate-in fade-in">
           <div className={`p-4 border ${analyze.data.verdict === 'likely_phishing' ? 'border-destructive bg-destructive/10 text-destructive' : analyze.data.verdict === 'suspicious' ? 'border-amber-500 bg-amber-500/10 text-amber-500' : 'border-emerald-500 bg-emerald-500/10 text-emerald-500'}`}>
             <div className="text-sm opacity-80 uppercase tracking-widest">결과 판정 / VERDICT</div>
             <div className="text-3xl font-bold uppercase mt-1">{analyze.data.verdict}</div>
             <div className="mt-2 text-sm">{analyze.data.summary}</div>
           </div>
           
           {analyze.data.indicators.length > 0 && (
             <div className="border border-border p-4">
               <h3 className="text-sm font-bold mb-3">탐지된 지표</h3>
               <ul className="list-disc pl-5 space-y-1 text-sm text-muted-foreground">
                 {analyze.data.indicators.map((ind, i) => <li key={i}>{ind}</li>)}
               </ul>
             </div>
           )}
         </div>
      )}
    </div>
  );
}

function HashTool({ initialTarget }: { initialTarget: string }) {
  const [text, setText] = useState(initialTarget);
  const hash = useComputeHash();

  const handleCompute = () => {
    if (text) { recordToolUse("해시 연산"); hash.mutate({ data: { text, algorithms: ["md5", "sha1", "sha256", "sha512"] } }); }
  };

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold text-primary uppercase">해시 연산 / HASH COMPUTE</h2>
      <div className="flex gap-2">
        <input type="text" value={text} onChange={e => setText(e.target.value)} placeholder="문자열 입력..." className="flex-1 bg-black/40 border border-border p-3 font-mono outline-none focus:border-primary" />
        <button onClick={handleCompute} disabled={hash.isPending || !text} className="px-6 bg-primary/20 text-primary border border-primary/50 hover:bg-primary/30 disabled:opacity-50">연산</button>
      </div>

      {hash.isSuccess && hash.data && (
        <div className="space-y-3 animate-in fade-in">
          {Object.entries(hash.data.results).map(([algo, h]) => (
            <div key={algo} className="border border-border p-3 bg-black/20">
              <div className="text-xs text-primary font-bold uppercase mb-1">{algo}</div>
              <div className="font-mono text-sm text-muted-foreground break-all select-all">{h}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function EncodeTool({ initialTarget }: { initialTarget: string }) {
  const [text, setText] = useState(initialTarget);
  const [op, setOp] = useState<"base64-encode"|"base64-decode"|"url-encode"|"url-decode"|"hex-encode"|"hex-decode">("base64-encode");
  const enc = useEncodeText();

  const handleProcess = () => {
    if (text) { recordToolUse("인코딩"); enc.mutate({ data: { text, operation: op } }); }
  };

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold text-primary uppercase">인코딩 & 디코딩 / ENCODE & DECODE</h2>
      
      <div className="flex gap-2">
        <select value={op} onChange={(e) => setOp(e.target.value as any)} className="bg-black border border-border p-3 text-sm text-primary outline-none focus:border-primary">
          <option value="base64-encode">Base64 Encode</option>
          <option value="base64-decode">Base64 Decode</option>
          <option value="url-encode">URL Encode</option>
          <option value="url-decode">URL Decode</option>
          <option value="hex-encode">Hex Encode</option>
          <option value="hex-decode">Hex Decode</option>
        </select>
      </div>

      <textarea value={text} onChange={e => setText(e.target.value)} placeholder="입력값..." className="w-full h-32 bg-black/40 border border-border p-3 text-sm font-mono outline-none focus:border-primary resize-none" />
      
      <button onClick={handleProcess} disabled={enc.isPending || !text} className="w-full py-3 bg-primary/20 text-primary border border-primary/50 hover:bg-primary/30 disabled:opacity-50">실행</button>

      {enc.isSuccess && enc.data && (
        <div className="border border-border p-4 bg-primary/5">
          <div className="text-xs text-primary font-bold uppercase mb-2">결과 / RESULT</div>
          <div className="font-mono text-sm text-foreground break-all select-all whitespace-pre-wrap">{enc.data.result}</div>
        </div>
      )}
    </div>
  );
}

function CveTool({ initialTarget }: { initialTarget: string }) {
  const [q, setQ] = useState(initialTarget);
  const { data: cves, isLoading, isError } = useSearchCve({ q }, { query: { enabled: q.length > 2, queryKey: getSearchCveQueryKey({ q }) } });

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold text-primary uppercase">CVE 취약점 검색 / CVE SEARCH</h2>
      
      <div className="relative">
        <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none">
          <Search className="w-5 h-5 text-primary/50" />
        </div>
        <input type="text" value={q} onChange={e => setQ(e.target.value)} placeholder="검색어 (예: apache, CVE-2021-44228)..." className="w-full bg-black/40 border border-border p-3 pl-10 outline-none focus:border-primary" />
      </div>

      {isLoading && q.length > 2 && <div className="py-10 flex justify-center"><RadarLoader /></div>}
      
      {isError && <div className="text-destructive text-sm p-4 border border-destructive/50 bg-destructive/10">검색 중 오류가 발생했거나 결과를 찾을 수 없습니다.</div>}

      {cves && (
        <div className="space-y-3">
          {cves.length === 0 ? (
            <div className="text-muted-foreground text-sm p-4 border border-border text-center">결과 없음</div>
          ) : (
            cves.map(c => (
              <div key={c.id} className="border border-border p-4 bg-black/20 hover:border-primary/50 transition-colors">
                <div className="flex justify-between items-start mb-2">
                  <a href={c.url} target="_blank" rel="noreferrer" className="text-lg font-bold text-primary hover:underline">{c.id}</a>
                  {c.score && <span className={`px-2 py-1 text-xs font-bold ${c.score >= 7 ? 'bg-destructive/20 text-destructive' : c.score >= 4 ? 'bg-amber-500/20 text-amber-500' : 'bg-primary/20 text-primary'}`}>CVSS {c.score}</span>}
                </div>
                <p className="text-sm text-muted-foreground line-clamp-3">{c.summary}</p>
                <div className="mt-3 text-xs opacity-50 flex gap-4">
                  <span>게시일: {new Date(c.published).toLocaleDateString()}</span>
                  {c.severity && <span>심각도: {c.severity}</span>}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

function IpTool({ initialTarget }: { initialTarget: string }) {
  const [ip, setIp] = useState(initialTarget);
  const lookup = useLookupIp();

  const handleLookup = (e: React.FormEvent) => {
    e.preventDefault();
    if (ip.trim()) { recordToolUse("IP 조회"); lookup.mutate({ data: { target: ip.trim() } }); }
  };

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold text-primary uppercase">IP 조회 / IP LOOKUP</h2>
      <form onSubmit={handleLookup} className="flex gap-2">
        <input required type="text" value={ip} onChange={e => setIp(e.target.value)}
          placeholder="예: 8.8.8.8" className="flex-1 bg-black/40 border border-border p-3 font-mono outline-none focus:border-primary" />
        <button disabled={lookup.isPending} className="px-6 bg-primary/20 text-primary border border-primary/50 hover:bg-primary/30 disabled:opacity-50">조회</button>
      </form>

      {lookup.isPending && <div className="py-10 flex justify-center"><RadarLoader /></div>}

      {lookup.isSuccess && lookup.data && (
        <div className="space-y-3 animate-in fade-in">
          {lookup.data.message && (
            <div className="p-3 border border-amber-500 bg-amber-500/10 text-amber-400 text-sm">{lookup.data.message}</div>
          )}
          <div className="grid grid-cols-2 gap-3">
            {[
              ["IP 주소", lookup.data.query],
              ["국가", lookup.data.country ?? lookup.data.countryCode],
              ["지역", lookup.data.regionName ?? lookup.data.region],
              ["도시", lookup.data.city],
              ["ISP", lookup.data.isp],
              ["조직", lookup.data.org],
              ["AS", lookup.data.as],
              ["좌표", lookup.data.lat != null ? `${lookup.data.lat}, ${lookup.data.lon}` : "—"],
            ].map(([label, value]) => (
              <div key={label as string} className="border border-border p-3 bg-black/20">
                <div className="text-xs text-muted-foreground mb-0.5">{label as string}</div>
                <div className="font-mono text-sm">{(value as string) || "—"}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function DnsTool({ initialTarget }: { initialTarget: string }) {
  const [domain, setDomain] = useState(initialTarget);
  const [recType, setRecType] = useState("A");
  const lookup = useLookupDns();

  const handleLookup = (e: React.FormEvent) => {
    e.preventDefault();
    if (domain.trim()) { recordToolUse("DNS 조회"); lookup.mutate({ data: { domain: domain.trim(), type: recType as any } }); }
  };

  const TYPE_COLORS: Record<string, string> = {
    A: "text-cyan-400", AAAA: "text-blue-400", MX: "text-purple-400",
    NS: "text-amber-400", TXT: "text-emerald-400", CNAME: "text-pink-400",
  };

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold text-primary uppercase">DNS 조회 / DNS LOOKUP</h2>
      <form onSubmit={handleLookup} className="flex gap-2">
        <input required type="text" value={domain} onChange={e => setDomain(e.target.value)}
          placeholder="예: google.com" className="flex-1 bg-black/40 border border-border p-3 font-mono outline-none focus:border-primary" />
        <select value={recType} onChange={e => setRecType(e.target.value)}
          className="bg-black border border-border p-3 text-sm text-primary outline-none focus:border-primary">
          {["A", "AAAA", "MX", "NS", "TXT", "CNAME", "SOA", "PTR"].map(t => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>
        <button disabled={lookup.isPending} className="px-6 bg-primary/20 text-primary border border-primary/50 hover:bg-primary/30 disabled:opacity-50">조회</button>
      </form>

      {lookup.isPending && <div className="py-10 flex justify-center"><RadarLoader /></div>}

      {lookup.isSuccess && lookup.data && (
        <div className="space-y-2 animate-in fade-in">
          {lookup.data.error && (
            <div className="p-3 border border-amber-500 bg-amber-500/10 text-amber-400 text-sm">{lookup.data.error}</div>
          )}
          <div className="text-xs text-muted-foreground">{lookup.data.domain} ({lookup.data.type}) — {lookup.data.records.length}개 레코드</div>
          {lookup.data.records.map((r, i) => (
            <div key={i} className="border border-border p-3 bg-black/20 flex items-start gap-4">
              <span className={`font-bold font-mono text-sm w-14 flex-shrink-0 ${TYPE_COLORS[r.type] ?? "text-muted-foreground"}`}>{r.type}</span>
              <span className="font-mono text-sm text-foreground break-all flex-1">{r.data}</span>
              {r.TTL && <span className="text-xs text-muted-foreground/50 flex-shrink-0">TTL: {r.TTL}</span>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function SslTool({ initialTarget }: { initialTarget: string }) {
  const [host, setHost] = useState(initialTarget);
  const check = useCheckSsl();

  const handleCheck = (e: React.FormEvent) => {
    e.preventDefault();
    if (host.trim()) { recordToolUse("SSL 점검"); check.mutate({ data: { hostname: host.trim().replace(/^https?:\/\//, "") } }); }
  };

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold text-primary uppercase">SSL 인증서 확인 / SSL CHECK</h2>
      <form onSubmit={handleCheck} className="flex gap-2">
        <input required type="text" value={host} onChange={e => setHost(e.target.value)}
          placeholder="예: google.com" className="flex-1 bg-black/40 border border-border p-3 font-mono outline-none focus:border-primary" />
        <button disabled={check.isPending} className="px-6 bg-primary/20 text-primary border border-primary/50 hover:bg-primary/30 disabled:opacity-50">확인</button>
      </form>

      {check.isPending && <div className="py-10 flex justify-center"><RadarLoader /></div>}

      {check.isSuccess && check.data && (
        <div className="space-y-3 animate-in fade-in">
          <div className={`p-4 border text-center ${check.data.valid ? "border-emerald-500 bg-emerald-500/10" : "border-destructive bg-destructive/10"}`}>
            <div className={`text-3xl font-bold ${check.data.valid ? "text-emerald-500" : "text-destructive"}`}>
              {check.data.valid ? "유효 / VALID" : "무효 / INVALID"}
            </div>
            {check.data.error && <div className="text-sm mt-1 text-destructive">{check.data.error}</div>}
          </div>
          {check.data.valid && (
            <div className="grid grid-cols-2 gap-3">
              {[
                ["호스트", check.data.hostname],
                ["발급 대상", check.data.subject],
                ["발급 기관", check.data.issuer],
                ["유효 시작", check.data.validFrom ? new Date(check.data.validFrom).toLocaleDateString("ko-KR") : "—"],
                ["만료 일시", check.data.validTo ? new Date(check.data.validTo).toLocaleDateString("ko-KR") : "—"],
                ["핑거프린트", check.data.fingerprint?.slice(0, 29) + "..."],
              ].map(([label, value]) => (
                <div key={label as string} className="border border-border p-3 bg-black/20">
                  <div className="text-xs text-muted-foreground mb-0.5">{label as string}</div>
                  <div className="font-mono text-sm break-all">{(value as string) || "—"}</div>
                </div>
              ))}
              <div className={`border p-3 col-span-2 text-center ${(check.data.daysLeft ?? 99) < 30 ? "border-amber-500 bg-amber-500/10 text-amber-400" : "border-emerald-500/30 bg-black/20"}`}>
                <div className="text-xs text-muted-foreground mb-0.5">잔여 유효 기간</div>
                <div className="text-2xl font-bold">{check.data.daysLeft}일</div>
              </div>
              {check.data.sans && check.data.sans.length > 0 && (
                <div className="border border-border p-3 bg-black/20 col-span-2">
                  <div className="text-xs text-muted-foreground mb-1">SAN (Subject Alternative Names)</div>
                  <div className="flex flex-wrap gap-1">
                    {check.data.sans.map((san, i) => (
                      <span key={i} className="text-xs font-mono bg-primary/10 border border-primary/20 text-primary px-1.5 py-0.5">{san}</span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function BreachTool({ initialTarget }: { initialTarget: string }) {
  const [pwd, setPwd] = useState(initialTarget);
  const { data, refetch, isFetching } = useCheckBreach({ password: pwd }, { query: { enabled: false, queryKey: getCheckBreachQueryKey({ password: pwd }) } });

  const handleCheck = (e: React.FormEvent) => {
    e.preventDefault();
    if(pwd) refetch();
  };

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold text-primary uppercase">비밀번호 유출 확인 / BREACH CHECK</h2>
      <p className="text-xs text-muted-foreground">K-Anonymity (k-익명성) 방식을 사용하여 비밀번호 원문을 전송하지 않고 해시 앞자리만 서버로 전송하여 유출 여부를 안전하게 검사합니다.</p>
      
      <form onSubmit={handleCheck} className="flex gap-2">
        <input required type="password" value={pwd} onChange={e => setPwd(e.target.value)} placeholder="검사할 비밀번호..." className="flex-1 bg-black/40 border border-border p-3 font-mono outline-none focus:border-primary" />
        <button disabled={isFetching} className="px-6 bg-primary/20 text-primary border border-primary/50 hover:bg-primary/30 disabled:opacity-50">검사</button>
      </form>

      {isFetching && <div className="py-10 flex justify-center"><RadarLoader /></div>}

      {data && !isFetching && (
        <div className={`p-6 border text-center animate-in fade-in zoom-in-95 ${data.breached ? 'border-destructive bg-destructive/10' : 'border-emerald-500 bg-emerald-500/10'}`}>
          <div className={`text-4xl mb-4 font-bold ${data.breached ? 'text-destructive' : 'text-emerald-500'}`}>
            {data.breached ? '유출됨 / BREACHED' : '안전함 / SAFE'}
          </div>
          <div className="text-sm text-foreground">{data.message}</div>
          {data.breached && <div className="mt-2 text-xl font-bold text-destructive">발견 횟수: {data.count.toLocaleString()}회</div>}
        </div>
      )}
    </div>
  );
}
