import { requireApiAuth } from "@/lib/auth/server-session";
import { loadNewsList } from "@/lib/news/fptn-news";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireApiAuth();
  if ("response" in auth) return auth.response;

  const url = new URL(req.url);
  const page = Math.max(1, Number(url.searchParams.get("page")) || 1);
  const category = url.searchParams.get("category")?.trim() ?? "";
  const q = url.searchParams.get("q")?.trim() ?? "";
  const list = await loadNewsList(page, 20, { category, q });
  return NextResponse.json(list);
}
