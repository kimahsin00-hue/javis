import { useEffect, useMemo, useRef, useState } from "react";
import { Copy, Check, AlertCircle, Clock, Hash } from "lucide-react";
import { recordToolUse } from "@/lib/usage-stats";

// ============= Shared bits =============

function CopyBtn({ text, label = "복사" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const onClick = () => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  };
  return (
    <button
      onClick={onClick}
      className="inline-flex items-center gap-1 text-[10px] tracking-widest uppercase px-2 py-1 border border-primary/40 text-primary hover:bg-primary/15 transition-colors"
    >
      {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
      {copied ? "복사됨" : label}
    </button>
  );
}

const inputClass =
  "w-full bg-black/60 border border-border p-3 font-mono text-xs text-foreground outline-none focus:border-primary placeholder:text-muted-foreground/40 resize-none";

// ============= JWT Decoder =============

function base64UrlDecode(s: string): string {
  s = s.replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  const bin = atob(s);
  try {
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  } catch {
    return bin;
  }
}

type JwtParts = {
  header: any;
  payload: any;
  signature: string;
  raw: { header: string; payload: string };
};

function decodeJwt(token: string): JwtParts | { error: string } {
  const parts = token.trim().split(".");
  if (parts.length !== 3) return { error: "토큰은 header.payload.signature 형식이어야 합니다." };
  try {
    const headerStr = base64UrlDecode(parts[0]);
    const payloadStr = base64UrlDecode(parts[1]);
    return {
      header: JSON.parse(headerStr),
      payload: JSON.parse(payloadStr),
      signature: parts[2],
      raw: { header: parts[0], payload: parts[1] },
    };
  } catch (e: any) {
    return { error: `디코딩 실패: ${e.message}` };
  }
}

const JWT_SAMPLE =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IlpFWkUxIE9wZXJhdG9yIiwicm9sZSI6ImFkbWluIiwiaWF0IjoxNzE0NDAwMDAwLCJleHAiOjk5OTk5OTk5OTl9.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c";

export function JwtTool() {
  const [input, setInput] = useState("");
  const decoded = useMemo(() => (input.trim() ? decodeJwt(input) : null), [input]);
  const recordedRef = useRef(false);
  useEffect(() => {
    if (decoded && !("error" in decoded) && !recordedRef.current) {
      recordToolUse("JWT 디코더");
      recordedRef.current = true;
    }
    if (!input) recordedRef.current = false;
  }, [decoded, input]);

  const isError = decoded && "error" in decoded;
  const result = !isError ? (decoded as JwtParts | null) : null;

  const now = Math.floor(Date.now() / 1000);
  const exp = result?.payload?.exp;
  const iat = result?.payload?.iat;
  const expired = exp && now > exp;
  const expiresIn = exp ? exp - now : null;
  const algNoneWarn = result?.header?.alg === "none";

  const fmtTs = (ts: number | undefined) => {
    if (!ts) return "—";
    return new Date(ts * 1000).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" });
  };
  const fmtDur = (sec: number) => {
    const abs = Math.abs(sec);
    const d = Math.floor(abs / 86400);
    const h = Math.floor((abs % 86400) / 3600);
    const m = Math.floor((abs % 3600) / 60);
    const parts = [];
    if (d) parts.push(`${d}일`);
    if (h) parts.push(`${h}시간`);
    if (m) parts.push(`${m}분`);
    return parts.length ? parts.join(" ") : `${abs}초`;
  };

  return (
    <div className="space-y-5">
      <h2 className="text-xl font-bold text-primary uppercase hud-glow">JWT 디코더 / JWT INSPECTOR</h2>

      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="text-[10px] tracking-widest uppercase text-muted-foreground">토큰 입력</label>
          <button
            onClick={() => setInput(JWT_SAMPLE)}
            className="text-[10px] text-primary/70 hover:text-primary tracking-widest uppercase"
          >
            샘플 토큰 불러오기
          </button>
        </div>
        <textarea
          rows={4}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="eyJhbGciOiJIUzI1NiIs...  (header.payload.signature)"
          className={inputClass + " break-all"}
        />
      </div>

      {isError && (
        <div className="p-3 border border-destructive bg-destructive/10 text-destructive text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4" /> {(decoded as any).error}
        </div>
      )}

      {result && (
        <div className="space-y-4">
          {/* Warnings */}
          {(algNoneWarn || expired) && (
            <div className="space-y-2">
              {algNoneWarn && (
                <div className="p-3 border border-destructive bg-destructive/10 text-destructive text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <span><b>alg: none</b> — 서명 우회 가능. 알고리즘 검증 누락 점검 필요.</span>
                </div>
              )}
              {expired && (
                <div className="p-3 border border-amber-500 bg-amber-500/10 text-amber-400 text-xs flex items-center gap-2">
                  <Clock className="w-4 h-4 flex-shrink-0" />
                  <span>토큰 만료됨 ({fmtDur(now - exp!)} 전)</span>
                </div>
              )}
            </div>
          )}

          {/* Quick claims */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
            <ClaimCell label="ALG" value={result.header.alg ?? "—"} highlight={algNoneWarn ? "destructive" : "primary"} />
            <ClaimCell label="TYP" value={result.header.typ ?? "—"} />
            <ClaimCell label="IAT (발급)" value={iat ? fmtTs(iat) : "—"} />
            <ClaimCell
              label="EXP (만료)"
              value={exp ? fmtTs(exp) : "—"}
              sub={exp ? (expired ? "만료됨" : `${fmtDur(expiresIn!)} 후`) : undefined}
              highlight={expired ? "destructive" : exp ? "secondary" : undefined}
            />
          </div>

          {/* Header & Payload */}
          <div className="grid md:grid-cols-2 gap-3">
            <JsonPanel title="HEADER" obj={result.header} />
            <JsonPanel title="PAYLOAD" obj={result.payload} />
          </div>

          {/* Signature */}
          <div className="hud-panel">
            <div className="hud-section-header flex items-center justify-between">
              <span>◆ SIGNATURE</span>
              <CopyBtn text={result.signature} />
            </div>
            <div className="p-3 font-mono text-xs text-muted-foreground break-all">{result.signature}</div>
          </div>
        </div>
      )}
    </div>
  );
}

function ClaimCell({ label, value, sub, highlight }: { label: string; value: string; sub?: string; highlight?: "primary" | "secondary" | "destructive" }) {
  const tone =
    highlight === "destructive" ? "text-destructive border-destructive/40 bg-destructive/5" :
    highlight === "secondary" ? "text-secondary border-secondary/40 bg-secondary/5" :
    highlight === "primary" ? "text-primary border-primary/40 bg-primary/5" :
    "text-foreground border-border bg-muted/10";
  return (
    <div className={`p-2 border ${tone}`}>
      <div className="text-[9px] tracking-widest uppercase opacity-70">{label}</div>
      <div className="text-xs font-mono mt-0.5 truncate">{value}</div>
      {sub && <div className="text-[10px] opacity-70 mt-0.5">{sub}</div>}
    </div>
  );
}

function JsonPanel({ title, obj }: { title: string; obj: any }) {
  const text = JSON.stringify(obj, null, 2);
  return (
    <div className="hud-panel">
      <div className="hud-section-header flex items-center justify-between">
        <span>◆ {title}</span>
        <CopyBtn text={text} />
      </div>
      <pre className="p-3 text-xs font-mono text-foreground overflow-x-auto leading-relaxed">{text}</pre>
    </div>
  );
}

// ============= HTTP Request Converter =============

type HttpReq = {
  method: string;
  url: string;
  headers: Record<string, string>;
  body: string;
  auth?: { user: string; pass: string };
};

function parseCurl(input: string): HttpReq | { error: string } {
  // Normalize line continuations and condense whitespace
  const text = input.replace(/\\\s*\n/g, " ").trim();
  if (!/^curl\b/i.test(text)) return { error: "curl 명령으로 시작해야 합니다." };

  // Tokenize respecting single/double quotes
  const tokens: string[] = [];
  const re = /'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|(\S+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    tokens.push(m[1] ?? m[2] ?? m[3]);
  }
  if (tokens[0]?.toLowerCase() !== "curl") return { error: "curl 명령이 아닙니다." };

  const req: HttpReq = { method: "GET", url: "", headers: {}, body: "" };
  for (let i = 1; i < tokens.length; i++) {
    const t = tokens[i];
    const next = tokens[i + 1];
    if (t === "-X" || t === "--request") { req.method = next?.toUpperCase() ?? "GET"; i++; }
    else if (t === "-H" || t === "--header") {
      if (next) {
        const idx = next.indexOf(":");
        if (idx > 0) req.headers[next.slice(0, idx).trim()] = next.slice(idx + 1).trim();
        i++;
      }
    }
    else if (t === "-d" || t === "--data" || t === "--data-raw" || t === "--data-binary" || t === "--data-urlencode") {
      req.body = next ?? "";
      if (req.method === "GET") req.method = "POST";
      i++;
    }
    else if (t === "-u" || t === "--user") {
      if (next) {
        const idx = next.indexOf(":");
        if (idx >= 0) req.auth = { user: next.slice(0, idx), pass: next.slice(idx + 1) };
        i++;
      }
    }
    else if (t === "-A" || t === "--user-agent") { if (next) { req.headers["User-Agent"] = next; i++; } }
    else if (t === "-e" || t === "--referer") { if (next) { req.headers["Referer"] = next; i++; } }
    else if (t === "-b" || t === "--cookie") { if (next) { req.headers["Cookie"] = next; i++; } }
    else if (t === "-G" || t === "--get") { req.method = "GET"; }
    else if (t === "-I" || t === "--head") { req.method = "HEAD"; }
    else if (t.startsWith("-")) { /* skip unknown flags + arg if it doesn't look like URL */ if (next && !/^https?:\/\//i.test(next) && !next.startsWith("-")) i++; }
    else if (!req.url && /^https?:\/\//i.test(t)) { req.url = t; }
    else if (!req.url) { req.url = t; }
  }

  if (!req.url) return { error: "URL을 찾을 수 없습니다." };
  return req;
}

function toCurl(r: HttpReq): string {
  const lines = [`curl -X ${r.method} '${r.url}'`];
  for (const [k, v] of Object.entries(r.headers)) lines.push(`  -H '${k}: ${v}'`);
  if (r.auth) lines.push(`  -u '${r.auth.user}:${r.auth.pass}'`);
  if (r.body) lines.push(`  --data-raw '${r.body.replace(/'/g, "'\\''")}'`);
  return lines.join(" \\\n");
}

function toHttpie(r: HttpReq): string {
  const parts = ["http", r.method, `'${r.url}'`];
  for (const [k, v] of Object.entries(r.headers)) parts.push(`'${k}:${v}'`);
  if (r.auth) parts.unshift(`-a ${r.auth.user}:${r.auth.pass}`);
  let cmd = parts.join(" ");
  if (r.body) {
    try {
      const obj = JSON.parse(r.body);
      const fields = Object.entries(obj).map(([k, v]) => `${k}=${typeof v === "string" ? `'${v}'` : JSON.stringify(v)}`).join(" ");
      cmd += " " + fields;
    } catch {
      cmd = `echo '${r.body.replace(/'/g, "'\\''")}' | ` + cmd;
    }
  }
  return cmd;
}

function toPython(r: HttpReq): string {
  const lines = ["import requests", "", `url = '${r.url}'`];
  if (Object.keys(r.headers).length) {
    lines.push(`headers = ${JSON.stringify(r.headers, null, 4).replace(/"/g, "'")}`);
  }
  if (r.auth) lines.push(`auth = ('${r.auth.user}', '${r.auth.pass}')`);
  let bodyArg: string | null = null;
  if (r.body) {
    try {
      JSON.parse(r.body);
      lines.push(`payload = ${r.body}`);
      bodyArg = "json=payload";
    } catch {
      lines.push(`payload = '${r.body.replace(/'/g, "\\'")}'`);
      bodyArg = "data=payload";
    }
  }
  const args = ["url"];
  if (Object.keys(r.headers).length) args.push("headers=headers");
  if (r.auth) args.push("auth=auth");
  if (bodyArg) args.push(bodyArg);
  lines.push("", `resp = requests.${r.method.toLowerCase()}(${args.join(", ")})`);
  lines.push("print(resp.status_code)");
  lines.push("print(resp.text)");
  return lines.join("\n");
}

function toFetch(r: HttpReq): string {
  const opts: any = { method: r.method };
  if (Object.keys(r.headers).length) opts.headers = r.headers;
  if (r.auth) {
    const enc = btoa(`${r.auth.user}:${r.auth.pass}`);
    opts.headers = { ...(opts.headers ?? {}), Authorization: `Basic ${enc}` };
  }
  if (r.body) opts.body = r.body;
  return `fetch('${r.url}', ${JSON.stringify(opts, null, 2)})\n  .then(r => r.json())\n  .then(console.log);`;
}

export function HttpTool() {
  const [input, setInput] = useState("");
  const [tab, setTab] = useState<"curl" | "httpie" | "python" | "fetch">("curl");

  const parsed = useMemo(() => (input.trim() ? parseCurl(input) : null), [input]);
  const isError = parsed && "error" in parsed;
  const req = !isError ? (parsed as HttpReq | null) : null;
  const recordedRef = useRef(false);
  useEffect(() => {
    if (req && !recordedRef.current) { recordToolUse("HTTP 변환"); recordedRef.current = true; }
    if (!input) recordedRef.current = false;
  }, [req, input]);

  const sample = `curl -X POST 'https://api.example.com/login' \\
  -H 'Content-Type: application/json' \\
  -H 'X-API-Key: abc123' \\
  --data-raw '{"username":"admin","password":"P@ss"}'`;

  const output = req
    ? tab === "curl" ? toCurl(req)
    : tab === "httpie" ? toHttpie(req)
    : tab === "python" ? toPython(req)
    : toFetch(req)
    : "";

  return (
    <div className="space-y-5">
      <h2 className="text-xl font-bold text-primary uppercase hud-glow">HTTP 요청 변환기 / HTTP CONVERTER</h2>
      <p className="text-xs text-muted-foreground">curl 명령을 붙여넣으면 httpie / Python requests / fetch 형식으로 변환됩니다.</p>

      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="text-[10px] tracking-widest uppercase text-muted-foreground">curl 명령 입력</label>
          <button
            onClick={() => setInput(sample)}
            className="text-[10px] text-primary/70 hover:text-primary tracking-widest uppercase"
          >
            샘플 불러오기
          </button>
        </div>
        <textarea
          rows={6}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={`curl -X POST 'https://...' -H 'Content-Type: application/json' -d '{...}'`}
          className={inputClass}
        />
      </div>

      {isError && (
        <div className="p-3 border border-destructive bg-destructive/10 text-destructive text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4" /> {(parsed as any).error}
        </div>
      )}

      {req && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
            <ClaimCell label="METHOD" value={req.method} highlight="primary" />
            <ClaimCell label="HEADERS" value={`${Object.keys(req.headers).length}개`} />
            <ClaimCell label="BODY" value={req.body ? `${req.body.length} bytes` : "없음"} />
            <ClaimCell label="AUTH" value={req.auth ? "Basic" : "없음"} highlight={req.auth ? "secondary" : undefined} />
          </div>

          <div className="hud-panel">
            <div className="hud-section-header flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-1">
                {(["curl", "httpie", "python", "fetch"] as const).map((t) => (
                  <button
                    key={t}
                    onClick={() => setTab(t)}
                    className={`px-2 py-1 text-[10px] tracking-widest uppercase border transition-colors ${
                      tab === t ? "border-primary bg-primary/15 text-primary" : "border-border text-muted-foreground hover:text-primary"
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <CopyBtn text={output} />
            </div>
            <pre className="p-3 text-xs font-mono text-foreground overflow-x-auto leading-relaxed whitespace-pre-wrap break-all">{output}</pre>
          </div>
        </div>
      )}
    </div>
  );
}

// ============= JSON Tool =============

export function JsonTool() {
  const [input, setInput] = useState("");
  const [output, setOutput] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handle = (mode: "format" | "minify" | "validate" | "sort" | "escape" | "unescape") => {
    recordToolUse("JSON 도구");
    setError(null);
    try {
      if (mode === "escape") {
        setOutput(JSON.stringify(input));
        return;
      }
      if (mode === "unescape") {
        setOutput(JSON.parse(input));
        return;
      }
      const parsed = JSON.parse(input);
      if (mode === "format") setOutput(JSON.stringify(parsed, null, 2));
      else if (mode === "minify") setOutput(JSON.stringify(parsed));
      else if (mode === "validate") setOutput(`✓ 유효한 JSON\n타입: ${Array.isArray(parsed) ? "Array" : typeof parsed}\n키 개수: ${typeof parsed === "object" && parsed !== null ? Object.keys(parsed).length : "N/A"}\n바이트: ${input.length}`);
      else if (mode === "sort") setOutput(JSON.stringify(sortKeys(parsed), null, 2));
    } catch (e: any) {
      setError(`JSON 파싱 실패: ${e.message}`);
      setOutput("");
    }
  };

  return (
    <div className="space-y-5">
      <h2 className="text-xl font-bold text-primary uppercase hud-glow">JSON 도구 / JSON UTILS</h2>

      <div className="grid md:grid-cols-2 gap-3">
        <div>
          <label className="text-[10px] tracking-widest uppercase text-muted-foreground mb-1 block">입력 INPUT</label>
          <textarea
            rows={14}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder='{"name":"jarvis","status":"online"}'
            className={inputClass}
          />
        </div>
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-[10px] tracking-widest uppercase text-muted-foreground">결과 OUTPUT</label>
            {output && <CopyBtn text={output} />}
          </div>
          <textarea
            rows={14}
            value={output}
            readOnly
            className={inputClass + " text-emerald-300/90"}
          />
        </div>
      </div>

      {error && (
        <div className="p-3 border border-destructive bg-destructive/10 text-destructive text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4" /> {error}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <ActionBtn onClick={() => handle("format")} label="정렬 / FORMAT" />
        <ActionBtn onClick={() => handle("minify")} label="최소화 / MINIFY" />
        <ActionBtn onClick={() => handle("sort")} label="키 정렬 / SORT KEYS" />
        <ActionBtn onClick={() => handle("validate")} label="검증 / VALIDATE" />
        <ActionBtn onClick={() => handle("escape")} label="이스케이프 / ESCAPE" />
        <ActionBtn onClick={() => handle("unescape")} label="언이스케이프 / UNESCAPE" />
      </div>
    </div>
  );
}

function sortKeys(obj: any): any {
  if (Array.isArray(obj)) return obj.map(sortKeys);
  if (obj && typeof obj === "object") {
    return Object.keys(obj).sort().reduce((acc: any, k) => {
      acc[k] = sortKeys(obj[k]);
      return acc;
    }, {});
  }
  return obj;
}

function ActionBtn({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      onClick={onClick}
      className="px-3 py-2 text-xs tracking-widest uppercase border border-primary/40 text-primary hover:bg-primary/15 transition-colors"
    >
      {label}
    </button>
  );
}

// ============= Regex Tester =============

const REGEX_LIBRARY: Array<{ name: string; pattern: string; desc: string }> = [
  { name: "이메일", pattern: "[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}", desc: "이메일 주소" },
  { name: "IPv4", pattern: "\\b(?:\\d{1,3}\\.){3}\\d{1,3}\\b", desc: "IPv4 주소" },
  { name: "URL", pattern: "https?:\\/\\/[^\\s]+", desc: "HTTP/HTTPS URL" },
  { name: "MD5", pattern: "\\b[a-f0-9]{32}\\b", desc: "MD5 해시 (소문자)" },
  { name: "SHA1", pattern: "\\b[a-f0-9]{40}\\b", desc: "SHA1 해시" },
  { name: "SHA256", pattern: "\\b[a-f0-9]{64}\\b", desc: "SHA256 해시" },
  { name: "UUID", pattern: "\\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\b", desc: "UUID v1-v5" },
  { name: "JWT", pattern: "eyJ[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+", desc: "JWT 토큰" },
  { name: "한국 주민번호", pattern: "\\b\\d{6}[- ]?\\d{7}\\b", desc: "주민등록번호 패턴" },
  { name: "한국 휴대폰", pattern: "01[016789][- ]?\\d{3,4}[- ]?\\d{4}", desc: "한국 휴대폰 번호" },
];

const REGEX_TEXT_LIMIT = 50_000;
const REGEX_PATTERN_LIMIT = 500;
const REGEX_MATCH_CAP = 1000;

export function RegexTool() {
  const [pattern, setPattern] = useState("");
  const [flags, setFlags] = useState("g");
  const [text, setText] = useState("");
  const recordedRef = useRef(false);

  const result = useMemo(() => {
    if (!pattern) return null;
    if (pattern.length > REGEX_PATTERN_LIMIT)
      return { matches: [], error: `패턴이 너무 깁니다 (최대 ${REGEX_PATTERN_LIMIT}자)`, capped: false };
    if (text.length > REGEX_TEXT_LIMIT)
      return { matches: [], error: `테스트 텍스트가 너무 깁니다 (최대 ${REGEX_TEXT_LIMIT.toLocaleString()}자)`, capped: false };
    try {
      const re = new RegExp(pattern, flags);
      const matches: Array<{ idx: number; len: number; value: string }> = [];
      let capped = false;
      if (flags.includes("g")) {
        let m: RegExpExecArray | null;
        while ((m = re.exec(text)) !== null) {
          matches.push({ idx: m.index, len: m[0].length, value: m[0] });
          if (m[0].length === 0) re.lastIndex++;
          if (matches.length >= REGEX_MATCH_CAP) { capped = true; break; }
        }
      } else {
        const m = re.exec(text);
        if (m) matches.push({ idx: m.index, len: m[0].length, value: m[0] });
      }
      return { matches, error: null as string | null, capped };
    } catch (e: any) {
      return { matches: [], error: e.message, capped: false };
    }
  }, [pattern, flags, text]);

  useEffect(() => {
    if (result && !result.error && result.matches.length > 0 && !recordedRef.current) {
      recordToolUse("정규식 테스트");
      recordedRef.current = true;
    }
    if (!pattern) recordedRef.current = false;
  }, [result, pattern]);

  const highlighted = useMemo(() => {
    if (!result || !result.matches.length) return null;
    const segs: Array<{ t: string; m: boolean }> = [];
    let last = 0;
    for (const m of result.matches) {
      if (m.idx > last) segs.push({ t: text.slice(last, m.idx), m: false });
      segs.push({ t: text.slice(m.idx, m.idx + m.len), m: true });
      last = m.idx + m.len;
    }
    if (last < text.length) segs.push({ t: text.slice(last), m: false });
    return segs;
  }, [result, text]);

  return (
    <div className="space-y-5">
      <h2 className="text-xl font-bold text-primary uppercase hud-glow">정규식 테스터 / REGEX TESTER</h2>

      <div className="flex gap-2 items-stretch">
        <div className="flex-1">
          <label className="text-[10px] tracking-widest uppercase text-muted-foreground mb-1 block">패턴 PATTERN</label>
          <input
            type="text"
            value={pattern}
            onChange={(e) => setPattern(e.target.value)}
            placeholder="\b[a-f0-9]{32}\b"
            className={inputClass.replace("resize-none", "")}
          />
        </div>
        <div className="w-32">
          <label className="text-[10px] tracking-widest uppercase text-muted-foreground mb-1 block">플래그</label>
          <input
            type="text"
            value={flags}
            onChange={(e) => setFlags(e.target.value)}
            placeholder="g, gi, gm..."
            className={inputClass.replace("resize-none", "")}
          />
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="text-[10px] tracking-widest uppercase text-muted-foreground">테스트 텍스트</label>
          {result && !result.error && (
            <span className="text-[10px] tracking-widest uppercase text-primary">
              매치 {result.matches.length}건
            </span>
          )}
        </div>
        <textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} className={inputClass} />
      </div>

      {result?.error && (
        <div className="p-3 border border-destructive bg-destructive/10 text-destructive text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4" /> 정규식 오류: {result.error}
        </div>
      )}

      {highlighted && (
        <div className="hud-panel">
          <div className="hud-section-header">◆ 매치 하이라이트</div>
          <pre className="p-3 text-xs font-mono leading-relaxed whitespace-pre-wrap break-all">
            {highlighted.map((s, i) => s.m ? (
              <span key={i} className="bg-primary/30 text-primary border-b border-primary">{s.t}</span>
            ) : (
              <span key={i} className="text-muted-foreground">{s.t}</span>
            ))}
          </pre>
        </div>
      )}

      {/* Library */}
      <div className="hud-panel">
        <div className="hud-section-header">◆ 자주 쓰는 패턴</div>
        <div className="grid md:grid-cols-2 gap-1.5 p-2">
          {REGEX_LIBRARY.map((p) => (
            <button
              key={p.name}
              onClick={() => setPattern(p.pattern)}
              className="text-left p-2 border border-border hover:border-primary/40 hover:bg-primary/5 transition-colors"
            >
              <div className="flex items-center gap-2">
                <Hash className="w-3 h-3 text-primary" />
                <span className="text-xs font-bold text-primary">{p.name}</span>
                <span className="text-[10px] text-muted-foreground">— {p.desc}</span>
              </div>
              <code className="text-[10px] text-emerald-300/70 break-all block mt-0.5">{p.pattern}</code>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// ============= Diff Tool =============

type DiffLine = { type: "eq" | "add" | "del"; line: string };

const DIFF_CELL_CAP = 2_000_000; // ~16MB int array, ~250ms compute on commodity HW

function diffLines(a: string, b: string): DiffLine[] {
  const aL = a.split("\n");
  const bL = b.split("\n");
  const m = aL.length, n = bL.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i][j] = aL[i] === bL[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const out: DiffLine[] = [];
  let i = 0, j = 0;
  while (i < m && j < n) {
    if (aL[i] === bL[j]) { out.push({ type: "eq", line: aL[i] }); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) { out.push({ type: "del", line: aL[i] }); i++; }
    else { out.push({ type: "add", line: bL[j] }); j++; }
  }
  while (i < m) out.push({ type: "del", line: aL[i++] });
  while (j < n) out.push({ type: "add", line: bL[j++] });
  return out;
}

export function DiffTool() {
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [computed, setComputed] = useState<DiffLine[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const compute = () => {
    setError(null);
    const aLines = a.split("\n").length;
    const bLines = b.split("\n").length;
    const cells = aLines * bLines;
    if (cells > DIFF_CELL_CAP) {
      setComputed(null);
      setError(`입력이 너무 큽니다 — 라인 곱 ${cells.toLocaleString()} > 한도 ${DIFF_CELL_CAP.toLocaleString()}. 입력을 줄여주세요.`);
      return;
    }
    recordToolUse("Diff 비교");
    setComputed(diffLines(a, b));
  };

  const stats = useMemo(() => {
    if (!computed) return null;
    let add = 0, del = 0, eq = 0;
    for (const l of computed) { if (l.type === "add") add++; else if (l.type === "del") del++; else eq++; }
    return { add, del, eq };
  }, [computed]);

  return (
    <div className="space-y-5">
      <h2 className="text-xl font-bold text-primary uppercase hud-glow">Diff 비교 / TEXT DIFF</h2>

      <div className="grid md:grid-cols-2 gap-3">
        <div>
          <label className="text-[10px] tracking-widest uppercase text-muted-foreground mb-1 block">원본 A</label>
          <textarea rows={10} value={a} onChange={(e) => setA(e.target.value)} className={inputClass} />
        </div>
        <div>
          <label className="text-[10px] tracking-widest uppercase text-muted-foreground mb-1 block">변경본 B</label>
          <textarea rows={10} value={b} onChange={(e) => setB(e.target.value)} className={inputClass} />
        </div>
      </div>

      <div className="flex items-center justify-between flex-wrap gap-2">
        <ActionBtn onClick={compute} label="비교 실행 / COMPARE" />
        {stats && (
          <div className="flex items-center gap-3 text-[10px] tracking-widest uppercase">
            <span className="text-emerald-400">+ 추가 {stats.add}</span>
            <span className="text-rose-400">− 삭제 {stats.del}</span>
            <span className="text-muted-foreground">= 동일 {stats.eq}</span>
          </div>
        )}
      </div>

      {error && (
        <div className="p-3 border border-destructive bg-destructive/10 text-destructive text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" /> {error}
        </div>
      )}

      {computed && (
        <div className="hud-panel">
          <div className="hud-section-header">◆ DIFF</div>
          <pre className="text-xs font-mono leading-relaxed overflow-x-auto">
            {computed.map((l, i) => (
              <div
                key={i}
                className={
                  l.type === "add"
                    ? "bg-emerald-500/10 text-emerald-300 px-3 border-l-2 border-emerald-400"
                    : l.type === "del"
                    ? "bg-rose-500/10 text-rose-300 px-3 border-l-2 border-rose-400"
                    : "px-3 text-muted-foreground/70 border-l-2 border-transparent"
                }
              >
                <span className="text-muted-foreground/40 mr-2">
                  {l.type === "add" ? "+" : l.type === "del" ? "−" : " "}
                </span>
                {l.line || "\u00A0"}
              </div>
            ))}
          </pre>
        </div>
      )}
    </div>
  );
}
