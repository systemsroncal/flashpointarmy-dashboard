import { requireApiAuth } from "@/lib/auth/server-session";
import { loadNewsArticle } from "@/lib/news/fptn-news";
import { awardSharePoints } from "@/lib/news/share-points";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const auth = await requireApiAuth();
  if ("response" in auth) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const row = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const slug = typeof row.slug === "string" ? row.slug.trim() : "";
  const network = typeof row.network === "string" ? row.network.trim() : "";
  if (!slug || !network) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const loaded = await loadNewsArticle(slug);
  if (!loaded.article) {
    return NextResponse.json({ error: "News article not found." }, { status: 404 });
  }

  try {
    const result = await awardSharePoints({
      userId: auth.user.id,
      newsId: loaded.article.id,
      newsSlug: loaded.article.slug,
      network,
    });
    if (result.reason === "invalid_network") {
      return NextResponse.json({ error: "Invalid network." }, { status: 400 });
    }
    return NextResponse.json(result);
  } catch {
    return NextResponse.json({ error: "Could not record points." }, { status: 503 });
  }
}
