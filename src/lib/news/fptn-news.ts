import { createAdminClient, hasSupabaseAdminEnv } from "@/utils/supabase/admin";
import DOMPurify from "isomorphic-dompurify";

export const FPTN_NEWS_ORIGIN = "https://fptn.com";
export const NEWS_SHARE_POINTS = 5;
export const NEWS_SHARE_GOAL = 10000;
export const NEWS_SHARE_NETWORKS = [
  "facebook",
  "x",
  "whatsapp",
  "linkedin",
  "telegram",
  "email",
  "copy",
] as const;

export type NewsShareNetwork = (typeof NEWS_SHARE_NETWORKS)[number];

export type FptnNewsArticle = {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  body: string;
  imageUrl: string | null;
  category: string | null;
  categorySlug: string | null;
  author: string | null;
  publishedAt: string | null;
  canonicalUrl: string;
  shareText: string;
  readingTimeMinutes: number | null;
  viewCount: number | null;
  isHot: boolean;
  isSpotlight: boolean;
};

export type NewsListResult = {
  articles: FptnNewsArticle[];
  page: number;
  limit: number;
  hasMore: boolean;
  stale: boolean;
  error: string | null;
  fetchedAt: string | null;
};

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/i;

export function dailyPointLimit(): number {
  const raw = process.env.NEWS_SHARE_DAILY_POINT_LIMIT?.trim() ?? "";
  const value = Number(raw);
  if (!Number.isInteger(value) || value < NEWS_SHARE_POINTS) return 100;
  return value;
}

export function canonicalNewsUrl(slug: string): string {
  return `${FPTN_NEWS_ORIGIN}/news/${slug}`;
}

export function isNewsShareNetwork(value: string): value is NewsShareNetwork {
  return (NEWS_SHARE_NETWORKS as readonly string[]).includes(value);
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function optionalNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return null;
}

function httpsUrl(value: unknown): string | null {
  const raw = text(value);
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:") return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function normalizeArticle(raw: unknown): FptnNewsArticle | null {
  const row = asRecord(raw);
  if (!row) return null;
  const slug = text(row.slug);
  const title = text(row.title);
  const id = text(row.id) || slug;
  if (!SLUG_RE.test(slug) || !title || !id) return null;
  const bodyRaw = typeof row.body === "string" ? row.body : "";
  const looksHtml = /<\/?[a-z][\s\S]*>/i.test(bodyRaw);
  const body = looksHtml
    ? DOMPurify.sanitize(bodyRaw, { USE_PROFILES: { html: true } })
    : bodyRaw;
  return {
    id,
    slug,
    title,
    excerpt: text(row.excerpt),
    body,
    imageUrl: httpsUrl(row.imageUrl),
    category: text(row.category) || null,
    categorySlug: text(row.categorySlug) || null,
    author: text(row.author) || null,
    publishedAt: text(row.publishedAt) || null,
    canonicalUrl: text(row.canonicalUrl) === canonicalNewsUrl(slug) ? canonicalNewsUrl(slug) : canonicalNewsUrl(slug),
    shareText: text(row.shareText) || title,
    readingTimeMinutes: optionalNumber(row.readingTimeMinutes),
    viewCount: optionalNumber(row.viewCount),
    isHot: row.isHot === true,
    isSpotlight: row.isSpotlight === true,
  };
}

function extractList(payload: unknown): unknown[] {
  if (Array.isArray(payload)) return payload;
  const row = asRecord(payload);
  if (!row) return [];
  for (const key of ["items", "news", "articles", "data", "results"]) {
    if (Array.isArray(row[key])) return row[key] as unknown[];
  }
  return [];
}

function extractArticle(payload: unknown): unknown {
  const row = asRecord(payload);
  if (!row) return payload;
  if (row.item && typeof row.item === "object") return row.item;
  for (const key of ["article", "news", "data"]) {
    if (row[key] && typeof row[key] === "object") return row[key];
  }
  return payload;
}

function listHasMore(payload: unknown, page: number, limit: number, count: number): boolean {
  const row = asRecord(payload);
  const pagination = row ? asRecord(row.pagination) : null;
  if (pagination && typeof pagination.hasMore === "boolean") return pagination.hasMore;
  if (pagination && typeof pagination.totalPages === "number") return page < pagination.totalPages;
  return count === limit;
}

function apiBase(): string {
  const raw = process.env.FPTN_NEWS_API_BASE?.trim() || FPTN_NEWS_ORIGIN;
  return raw.replace(/\/$/, "");
}

async function fptnGet(path: string): Promise<unknown> {
  const secret = process.env.CHAPTERS_NEWS_SECRET?.trim() ?? "";
  if (!secret) throw new Error("missing_secret");
  const response = await fetch(`${apiBase()}${path}`, {
    headers: { Authorization: `Bearer ${secret}`, Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`fptn_${response.status}`);
  return response.json();
}

async function readListCache(): Promise<{ articles: FptnNewsArticle[]; fetchedAt: string | null }> {
  if (!hasSupabaseAdminEnv()) return { articles: [], fetchedAt: null };
  const admin = createAdminClient();
  const { data } = await admin.from("fptn_news_list_cache").select("payload, fetched_at").eq("id", 1).maybeSingle();
  const payload = data?.payload;
  const articles = extractList(payload)
    .map(normalizeArticle)
    .filter((item): item is FptnNewsArticle => Boolean(item));
  return { articles, fetchedAt: typeof data?.fetched_at === "string" ? data.fetched_at : null };
}

async function writeListCache(articles: FptnNewsArticle[]) {
  if (!hasSupabaseAdminEnv() || articles.length === 0) return;
  const admin = createAdminClient();
  await admin.from("fptn_news_list_cache").upsert({
    id: 1,
    payload: articles,
    fetched_at: new Date().toISOString(),
  });
  await admin.from("fptn_news_articles").upsert(
    articles.map((article) => ({
      slug: article.slug,
      news_id: article.id,
      payload: article,
      fetched_at: new Date().toISOString(),
    }))
  );
}

async function readArticleCache(slug: string): Promise<FptnNewsArticle | null> {
  if (!hasSupabaseAdminEnv()) return null;
  const admin = createAdminClient();
  const { data } = await admin.from("fptn_news_articles").select("payload").eq("slug", slug).maybeSingle();
  return normalizeArticle(data?.payload);
}

function articleMatches(article: FptnNewsArticle, category: string, q: string): boolean {
  if (category) {
    const slug = (article.categorySlug || "").toLowerCase();
    const label = (article.category || "")
      .toLowerCase()
      .replace(/\./g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    if (slug !== category.toLowerCase() && label !== category.toLowerCase()) return false;
  }
  if (q) {
    const haystack = `${article.title} ${article.excerpt} ${article.category ?? ""}`.toLowerCase();
    if (!haystack.includes(q.toLowerCase())) return false;
  }
  return true;
}

async function fetchNewsPage(page: number, limit: number, category: string, q: string) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (category) params.set("category", category);
  if (q) params.set("q", q);
  const payload = await fptnGet(`/api/internal/chapters-news?${params.toString()}`);
  const articles = extractList(payload)
    .map(normalizeArticle)
    .filter((item): item is FptnNewsArticle => Boolean(item));
  return { payload, articles };
}

export async function loadNewsList(
  page = 1,
  limit = 20,
  filters: { category?: string; q?: string } = {}
): Promise<NewsListResult> {
  const safePage = Number.isInteger(page) && page > 0 ? page : 1;
  const safeLimit = Number.isInteger(limit) && limit > 0 && limit <= 50 ? limit : 20;
  const category = filters.category?.trim() ?? "";
  const q = filters.q?.trim() ?? "";
  const filtered = Boolean(category || q);
  try {
    let articles: FptnNewsArticle[] = [];
    let hasMore = false;
    if (!filtered) {
      const fetched = await fetchNewsPage(safePage, safeLimit, "", "");
      articles = fetched.articles;
      if (articles.length === 0) throw new Error("empty");
      hasMore = listHasMore(fetched.payload, safePage, safeLimit, articles.length);
      if (safePage === 1) await writeListCache(articles);
    } else {
      const matched: FptnNewsArticle[] = [];
      const seen = new Set<string>();
      let sourcePage = 1;
      let sourceHasMore = true;
      while (sourceHasMore && sourcePage <= 8 && matched.length < safePage * safeLimit + 1) {
        const fetched = await fetchNewsPage(sourcePage, 20, category, q);
        for (const article of fetched.articles) {
          if (seen.has(article.slug) || !articleMatches(article, category, q)) continue;
          seen.add(article.slug);
          matched.push(article);
        }
        sourceHasMore = listHasMore(fetched.payload, sourcePage, 20, fetched.articles.length) && fetched.articles.length > 0;
        sourcePage += 1;
      }
      const start = (safePage - 1) * safeLimit;
      articles = matched.slice(start, start + safeLimit);
      hasMore = matched.length > start + safeLimit || sourceHasMore;
      if (hasSupabaseAdminEnv() && articles.length > 0) {
        const admin = createAdminClient();
        await admin.from("fptn_news_articles").upsert(
          articles.map((article) => ({
            slug: article.slug,
            news_id: article.id,
            payload: article,
            fetched_at: new Date().toISOString(),
          }))
        );
      }
    }
    return {
      articles,
      page: safePage,
      limit: safeLimit,
      hasMore,
      stale: false,
      error: null,
      fetchedAt: new Date().toISOString(),
    };
  } catch {
    if (filtered) {
      return {
        articles: [],
        page: safePage,
        limit: safeLimit,
        hasMore: false,
        stale: false,
        error: "FlashPoint Network news is unavailable right now.",
        fetchedAt: null,
      };
    }
    const cached = await readListCache();
    return {
      articles: cached.articles,
      page: safePage,
      limit: safeLimit,
      hasMore: false,
      stale: cached.articles.length > 0,
      error: "FlashPoint Network news is unavailable right now.",
      fetchedAt: cached.fetchedAt,
    };
  }
}

export async function loadNewsArticle(slug: string): Promise<{
  article: FptnNewsArticle | null;
  stale: boolean;
  error: string | null;
}> {
  if (!SLUG_RE.test(slug)) return { article: null, stale: false, error: "News article not found." };
  try {
    const payload = await fptnGet(`/api/internal/chapters-news/${encodeURIComponent(slug)}`);
    const article = normalizeArticle(extractArticle(payload));
    if (!article || article.slug !== slug) throw new Error("invalid_article");
    if (hasSupabaseAdminEnv()) {
      const admin = createAdminClient();
      await admin.from("fptn_news_articles").upsert({
        slug: article.slug,
        news_id: article.id,
        payload: article,
        fetched_at: new Date().toISOString(),
      });
    }
    return { article, stale: false, error: null };
  } catch {
    const cached = await readArticleCache(slug);
    if (cached) {
      return {
        article: cached,
        stale: true,
        error: "FlashPoint Network news is unavailable right now. Showing the last saved copy.",
      };
    }
    return { article: null, stale: false, error: "FlashPoint Network news is unavailable right now." };
  }
}
