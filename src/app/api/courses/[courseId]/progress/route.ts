import { NextResponse } from "next/server";
import { MODULE_SLUGS } from "@/config/modules";
import { loadModulePermissions } from "@/lib/auth/load-permissions";
import { requireApiAuth } from "@/lib/auth/server-session";
import { loadCourseProgressPage, loadCourseProgressSummary } from "@/lib/courses/load-course-progress-page";
import { can } from "@/types/permissions";
import { createAdminClient } from "@/utils/supabase/admin";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const SORTS = new Set(["user", "city", "state", "role", "done", "progress"]);
const ROLES = new Set(["all", "member", "leader"]);

export async function GET(req: Request, context: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await context.params;
  if (!UUID_RE.test(courseId)) {
    return NextResponse.json({ error: "Course not found." }, { status: 404 });
  }

  const authResult = await requireApiAuth();
  if ("response" in authResult) return authResult.response;
  const { supabase, user } = authResult;

  const permissions = await loadModulePermissions(supabase, user.id);
  if (!can(permissions, MODULE_SLUGS.courses, "read")) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const { data: course } = await supabase
    .from("courses")
    .select("id, title")
    .eq("id", courseId)
    .maybeSingle();
  if (!course) {
    return NextResponse.json({ error: "Course not found." }, { status: 404 });
  }

  const url = new URL(req.url);
  const page = Math.max(0, Number(url.searchParams.get("page") || 0));
  const perPage = Math.min(100, Math.max(1, Number(url.searchParams.get("perPage") || 25)));
  const role = ROLES.has(url.searchParams.get("role") || "") ? (url.searchParams.get("role") as string) : "all";
  const sortRaw = url.searchParams.get("sort") || "user";
  const sort = SORTS.has(sortRaw) ? sortRaw : "user";
  const ascending = (url.searchParams.get("order") || "asc") !== "desc";
  const q = (url.searchParams.get("q") || "").trim();
  const chapterParam = url.searchParams.get("chapterId") || "all";
  const state = (url.searchParams.get("state") || "all").trim().toUpperCase();
  const chapterId =
    chapterParam !== "all" && UUID_RE.test(chapterParam) ? chapterParam : null;

  const admin = createAdminClient();
  try {
    const summary = await loadCourseProgressSummary(admin, {
      id: course.id as string,
      title: course.title as string,
    });
    if (!summary) {
      return NextResponse.json({ rows: [], total: 0, page, perPage });
    }
    const result = await loadCourseProgressPage({
      admin,
      sessionIds: summary.countableSessionIds,
      quizIds: summary.quizIds,
      totalSessions: summary.totalSessions,
      page,
      perPage,
      q,
      role,
      chapterId,
      state: chapterId || state === "ALL" ? null : state,
      sort,
      ascending,
    });
    return NextResponse.json({ ...result, page, perPage });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not load course progress." },
      { status: 500 }
    );
  }
}
