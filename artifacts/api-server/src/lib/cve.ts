import { logger } from "./logger";

export interface CveEntry {
  id: string;
  published: string;
  summary: string;
  severity: string | null;
  score: number | null;
  url: string;
}

const NVD_URL = "https://services.nvd.nist.gov/rest/json/cves/2.0";

export async function searchCve(
  query: string,
  limit: number = 10,
): Promise<CveEntry[]> {
  const params = new URLSearchParams();
  params.set("resultsPerPage", String(Math.min(20, limit)));

  if (/^CVE-\d{4}-\d{4,}$/i.test(query.trim())) {
    params.set("cveId", query.trim().toUpperCase());
  } else {
    params.set("keywordSearch", query);
  }

  const url = `${NVD_URL}?${params.toString()}`;

  let res: Response;
  try {
    res = await fetch(url, {
      headers: { "User-Agent": "JARVIS-Assistant/1.0" },
      signal: AbortSignal.timeout(15000),
    });
  } catch (err) {
    logger.warn({ err }, "NVD fetch failed");
    throw new Error("CVE 데이터베이스 호출에 실패했습니다.");
  }

  if (!res.ok) {
    logger.warn({ status: res.status }, "NVD non-200");
    throw new Error(`NVD 응답 오류: ${res.status}`);
  }

  const data = (await res.json()) as {
    vulnerabilities?: Array<{
      cve: {
        id: string;
        published: string;
        descriptions: { lang: string; value: string }[];
        metrics?: {
          cvssMetricV31?: Array<{
            cvssData: { baseScore: number; baseSeverity: string };
          }>;
          cvssMetricV30?: Array<{
            cvssData: { baseScore: number; baseSeverity: string };
          }>;
          cvssMetricV2?: Array<{
            cvssData: { baseScore: number };
            baseSeverity?: string;
          }>;
        };
      };
    }>;
  };

  const items = data.vulnerabilities ?? [];
  return items.slice(0, limit).map((v) => {
    const cve = v.cve;
    const desc =
      cve.descriptions.find((d) => d.lang === "en")?.value ??
      cve.descriptions[0]?.value ??
      "";
    const m31 = cve.metrics?.cvssMetricV31?.[0]?.cvssData;
    const m30 = cve.metrics?.cvssMetricV30?.[0]?.cvssData;
    const m2 = cve.metrics?.cvssMetricV2?.[0];
    const score = m31?.baseScore ?? m30?.baseScore ?? m2?.cvssData.baseScore ?? null;
    const severity =
      m31?.baseSeverity ?? m30?.baseSeverity ?? m2?.baseSeverity ?? null;
    return {
      id: cve.id,
      published: cve.published,
      summary: desc,
      severity,
      score,
      url: `https://nvd.nist.gov/vuln/detail/${cve.id}`,
    };
  });
}
