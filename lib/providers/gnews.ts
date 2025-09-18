// lib/providers/gnews.ts
import type { SummaryItem, SourceRef } from "@/types";

const CSV = (s?: string | null) =>
  (s ? s.split(",").map((x) => x.trim().toLowerCase()).filter(Boolean) : []) as string[];
const toSet = (arr: string[]) => new Set(arr.map((s) => s.toLowerCase()));

const GNEWS_URL = "https://gnews.io/api/v4/search";

export type ProviderFilters = {
  preset?: string;
  q?: string;
  lang?: string;        // "en"
  country?: string;     // e.g., "us" (applied by default for preset=top)
  from?: string;        // ISO8601
  to?: string;          // ISO8601
  page?: number;        // 1-based start page
  pages?: number;       // how many pages to aggregate (1..5)
  sortby?: "publishedAt" | "relevance";
  max?: number;         // 1–10 per request
};

function domainFromUrl(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

function buildQueryFromEnv(baseQ?: string): string {
  const q = (baseQ || "").trim();
  if (q) return q;
  const kw = CSV(process.env.NEWS_BLACK_KEYWORDS);
  if (!kw.length) return "top";
  // Build an OR query that stays short (gnews has URL length limits)
  const limited = kw.slice(0, 6); // keep it small to avoid 414s
  // e.g., ("black" OR "african american" OR "civil rights")
  const orExpr = "(" + limited.map((k) => `"${k}"`).join(" OR ") + ")";
  return orExpr;
}

export async function fetchGNews(filters: ProviderFilters = {}): Promise<SummaryItem[]> {
  const apiKey = process.env.GNEWS_API_KEY;
  if (!apiKey) return [];

  const allowList = toSet(CSV(process.env.NEWS_DOMAIN_ALLOWLIST));

  const perPage = Math.min(Math.max(filters.max ?? 10, 1), 10);
  const startPage = Math.max(filters.page ?? 1, 1);
  const pages = Math.min(Math.max(filters.pages ?? 1, 1), 5); // cap aggregation to 5 pages to avoid rate issues

  const aggregate: Array<{
    title?: string;
    description?: string;
    content?: string;
    url?: string;
    image?: string | null;
    publishedAt?: string;
    source?: { name?: string; url?: string };
  }> = [];

  for (let pi = 0; pi < pages; pi++) {
    const params = new URLSearchParams();
    params.set("q", buildQueryFromEnv(filters.q));
    params.set("lang", filters.lang || "en");
    // Apply country=us by default when preset=top unless caller overrides
    const country = filters.country || (filters.preset === "top" ? "us" : "");
    if (country) params.set("country", country);
    params.set("page", String(startPage + pi));
    params.set("max", String(perPage));
    params.set("token", apiKey);
    if (filters.from) params.set("from", filters.from);
    if (filters.to) params.set("to", filters.to);
    params.set("sortby", filters.sortby || "publishedAt");

    try {
      const res = await fetch(`${GNEWS_URL}?${params.toString()}`, { next: { revalidate: 180 } });
      if (!res.ok) break;
      const data = (await res.json()) as {
        totalArticles: number;
        articles?: Array<{
          title?: string;
          description?: string;
          content?: string;
          url?: string;
          image?: string | null;
          publishedAt?: string;
          source?: { name?: string; url?: string };
        }>;
      };
      const pageArticles = data.articles ?? [];
      aggregate.push(...pageArticles);
      // stop early if we got fewer than perPage (no more pages)
      if (pageArticles.length < perPage) break;
    } catch {
      break;
    }
  }

  const articles = aggregate;
  const items: SummaryItem[] = [];
  const seen = new Set<string>();

  for (const a of articles) {
    if (!a?.url) continue; // must have a URL to key & link
    if (seen.has(a.url)) continue;
    seen.add(a.url);
    const domain = domainFromUrl(a.url) || domainFromUrl(a.source?.url || "");
    if (allowList.size && domain && !allowList.has(domain.toLowerCase())) continue;
    const sources: SourceRef[] = [{ title: a.title || domain || "Source", url: a.url, domain }];
    items.push({
      id: a.url,
      title: a.title || "Untitled",
      url: a.url,
      imageUrl: a.image || undefined,
      source: domain,
      publishedAt: a.publishedAt ? new Date(a.publishedAt).toISOString() : new Date().toISOString(),
      oneLiner: a.description || (a.content ? a.content.slice(0, 140) : ""),
      bullets: [],         // your summarize step will fill these
      colorNote: "",
      sources,
    });
  }

  return items;
}