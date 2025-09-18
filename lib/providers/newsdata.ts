// NewsData.io docs: https://newsdata.io/
import type { SummaryItem, SourceRef } from "@/types";

const CSV = (s?: string | null) =>
  (s ? s.split(",").map((x) => x.trim().toLowerCase()).filter(Boolean) : []) as string[];
const toSet = (arr: string[]) => new Set(arr.map((s) => s.toLowerCase()));

const BASE = "https://newsdata.io/api/1/news";

export type ProviderFilters = {
  preset?: string;
  q?: string;
  lang?: string;       // "en"
  country?: string;    // e.g., "us"
  category?: string;   // e.g., "top,world"
  from?: string;       // YYYY-MM-DD
  to?: string;         // YYYY-MM-DD
  page?: number;       // start page (newsdata may also return a token; we treat this as a simple page index)
  pages?: number;      // how many pages to aggregate (1..5)
  size?: number;       // items per page (default 10, max per API limits)
};

function domainFromUrl(url: string): string {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; }
}

function buildQueryFromEnv(baseQ?: string): string {
  const q = (baseQ || "").trim();
  if (q) return q;
  const kw = CSV(process.env.NEWS_BLACK_KEYWORDS);
  if (!kw.length) return "top";
  const limited = kw.slice(0, 6);
  return "(" + limited.map((k) => `"${k}"`).join(" OR ") + ")";
}

export async function fetchNewsData(filters: ProviderFilters = {}): Promise<SummaryItem[]> {
  const apiKey = process.env.NEWSDATA_API_KEY;
  if (!apiKey) return [];

  const allowList = toSet(CSV(process.env.NEWS_DOMAIN_ALLOWLIST));
  const perPage = Math.min(Math.max(filters.size ?? 10, 1), 50); // NewsData supports up to 50 on some plans; safe cap
  const startPage = Math.max(filters.page ?? 1, 1);
  const pages = Math.min(Math.max(filters.pages ?? 1, 1), 5);

  const aggregate: Array<{
    title?: string;
    link?: string;
    image_url?: string | null;
    pubDate?: string;
    source_id?: string | null;
    source_url?: string | null;
    description?: string | null;
    content?: string | null;
  }> = [];

  for (let pi = 0; pi < pages; pi++) {
    const params = new URLSearchParams({
      apikey: apiKey,
      q: buildQueryFromEnv(filters.q),
      language: filters.lang || "en",
      from_date: filters.from || "",
      to_date: filters.to || "",
      page: String(startPage + pi),
      country: filters.country || (filters.preset === "top" ? "us" : ""),
      category: filters.category || "",
      size: String(perPage),
    });

    try {
      const res = await fetch(`${BASE}?${params.toString()}`, { next: { revalidate: 180 } });
      if (!res.ok) break;
      const data = await res.json() as {
        status: string;
        results?: Array<{
          title?: string;
          link?: string;
          image_url?: string | null;
          pubDate?: string;
          source_id?: string | null;
          source_url?: string | null;
          description?: string | null;
          content?: string | null;
        }>;
      };
      const pageResults = data.results || [];
      aggregate.push(...pageResults);
      if (pageResults.length < perPage) break; // early stop if fewer than requested
    } catch {
      break;
    }
  }

  const seen = new Set<string>();
  return aggregate
    .filter(a => {
      const url = a.link || "";
      if (!url) return false;
      if (seen.has(url)) return false;
      seen.add(url);
      const dom = domainFromUrl(url) || (a.source_id || "");
      if (allowList.size && dom && !allowList.has(dom.toLowerCase())) return false;
      return true;
    })
    .map(a => {
      const url = a.link || "";
      const domain = url ? domainFromUrl(url) : (a.source_id || "");
      const sources: SourceRef[] = url ? [{ title: a.title || domain, url, domain }] : [];
      return {
        id: url,
        title: a.title || "Untitled",
        url,
        imageUrl: a.image_url || undefined,
        source: domain,
        publishedAt: a.pubDate ? new Date(a.pubDate).toISOString() : new Date().toISOString(),
        oneLiner: a.description || (a.content ? a.content.slice(0, 140) : ""),
        bullets: [],
        colorNote: "",
        sources,
      } as SummaryItem;
    });
}