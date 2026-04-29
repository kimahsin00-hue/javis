import { XMLParser } from "fast-xml-parser";

export type Feed = {
  id: string;
  name: string;
  category: "kr" | "global" | "advisory";
  url: string;
  lang: "ko" | "en";
  desc: string;
};

export const FEEDS: Feed[] = [
  // Korean sources
  {
    id: "boannews",
    name: "보안뉴스",
    category: "kr",
    url: "https://www.boannews.com/media/news_rss.xml?mkind=1",
    lang: "ko",
    desc: "국내 보안업계 최신 뉴스",
  },
  {
    id: "dailysecu",
    name: "데일리시큐",
    category: "kr",
    url: "https://www.dailysecu.com/rss/allArticle.xml",
    lang: "ko",
    desc: "국내 보안 종합 매체",
  },
  // Global / English
  {
    id: "thn",
    name: "The Hacker News",
    category: "global",
    url: "https://feeds.feedburner.com/TheHackersNews",
    lang: "en",
    desc: "글로벌 사이버보안 뉴스",
  },
  {
    id: "bleeping",
    name: "BleepingComputer",
    category: "global",
    url: "https://www.bleepingcomputer.com/feed/",
    lang: "en",
    desc: "랜섬웨어·취약점·인시던트 보도",
  },
  {
    id: "krebs",
    name: "Krebs on Security",
    category: "global",
    url: "https://krebsonsecurity.com/feed/",
    lang: "en",
    desc: "딥다이브 인시던트 분석",
  },
  // Advisories
  {
    id: "cisa",
    name: "CISA Advisories",
    category: "advisory",
    url: "https://www.cisa.gov/cybersecurity-advisories/all.xml",
    lang: "en",
    desc: "美 CISA 공식 권고",
  },
];

export type FeedItem = {
  title: string;
  link: string;
  pubDate: string;
  summary: string;
  source: string;
  sourceName: string;
};

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  textNodeName: "#text",
  parseTagValue: false,
  trimValues: true,
});

const stripHtml = (s: string): string =>
  s.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n))).replace(/\s+/g, " ").trim();

const text = (n: any): string => {
  if (n == null) return "";
  if (typeof n === "string") return n;
  if (typeof n === "object") {
    if ("#text" in n) return String(n["#text"] ?? "");
    if ("@_href" in n) return String(n["@_href"] ?? "");
  }
  return String(n);
};

function pickArr<T>(x: T | T[] | undefined): T[] {
  if (!x) return [];
  return Array.isArray(x) ? x : [x];
}

function parseFeedXml(xml: string, source: Feed): FeedItem[] {
  const data = xmlParser.parse(xml);
  // RSS 2.0
  if (data.rss?.channel) {
    const items = pickArr<any>(data.rss.channel.item);
    return items.map((it) => ({
      title: stripHtml(text(it.title)),
      link: text(it.link),
      pubDate: text(it.pubDate ?? it["dc:date"] ?? ""),
      summary: stripHtml(text(it.description ?? it["content:encoded"] ?? "")).slice(0, 280),
      source: source.id,
      sourceName: source.name,
    }));
  }
  // Atom
  if (data.feed?.entry) {
    const items = pickArr<any>(data.feed.entry);
    return items.map((it) => {
      const linkObj = pickArr<any>(it.link)[0];
      const link = typeof linkObj === "string" ? linkObj : linkObj?.["@_href"] ?? "";
      return {
        title: stripHtml(text(it.title)),
        link,
        pubDate: text(it.published ?? it.updated ?? ""),
        summary: stripHtml(text(it.summary ?? it.content ?? "")).slice(0, 280),
        source: source.id,
        sourceName: source.name,
      };
    });
  }
  return [];
}

// In-memory cache: 5min TTL per source
const CACHE_TTL_MS = 5 * 60 * 1000;
const cache = new Map<string, { ts: number; items: FeedItem[] }>();

function detectEncoding(buf: Uint8Array, contentType: string | null): string {
  // Sniff the first ~200 bytes for the XML declaration
  const head = new TextDecoder("ascii", { fatal: false }).decode(buf.subarray(0, 200));
  const m = head.match(/encoding\s*=\s*["']([^"']+)["']/i);
  if (m) return m[1].toLowerCase();
  if (contentType) {
    const cm = contentType.match(/charset=([^\s;]+)/i);
    if (cm) return cm[1].toLowerCase();
  }
  return "utf-8";
}

function decodeXml(buf: ArrayBuffer, contentType: string | null): string {
  const u8 = new Uint8Array(buf);
  let enc = detectEncoding(u8, contentType);
  // Normalize aliases
  if (enc === "ks_c_5601-1987" || enc === "ksc5601") enc = "euc-kr";
  try {
    return new TextDecoder(enc, { fatal: false }).decode(u8);
  } catch {
    return new TextDecoder("utf-8", { fatal: false }).decode(u8);
  }
}

export async function fetchFeed(feed: Feed, signal?: AbortSignal): Promise<FeedItem[]> {
  const cached = cache.get(feed.id);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) return cached.items;

  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 8000);
  try {
    const resp = await fetch(feed.url, {
      signal: signal ?? ctrl.signal,
      headers: { "User-Agent": "ZEZE1-OS/1.0 (+security-news-aggregator)" },
    });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const buf = await resp.arrayBuffer();
    const xml = decodeXml(buf, resp.headers.get("content-type"));
    const items = parseFeedXml(xml, feed).slice(0, 30);
    cache.set(feed.id, { ts: Date.now(), items });
    return items;
  } finally {
    clearTimeout(t);
  }
}

export function findFeed(id: string): Feed | undefined {
  return FEEDS.find((f) => f.id === id);
}
