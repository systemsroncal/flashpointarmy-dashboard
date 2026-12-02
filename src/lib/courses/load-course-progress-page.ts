import {
  listDashboardUsersByIds,
  listProfilesByIds,
  listRoleNamesByUserIds,
  preferNonEmptyAddr,
} from "@/lib/admin/dashboard-user-queries";
import { graduateBadgeRoleFromRoles } from "@/lib/courses/course-completion";
import {
  progressRoleBucketFromSlugs,
  type CourseCompletionRow,
} from "@/lib/courses/course-completion-stats";
import {
  filterCountableSessionIds,
  isQuizOnlySession,
  type SessionElementTypeRow,
} from "@/lib/courses/session-counting";
import type { CourseProgressRow } from "@/components/dashboard/courses/CourseProgressUsersTable";
import type { SupabaseClient } from "@supabase/supabase-js";

export type CourseProgressSummary = {
  completionRow: CourseCompletionRow;
  totalWithProgress: number;
  memberLeaderTotal: number;
  totalSessions: number;
  quizOnlySessionCount: number;
  quizIds: string[];
  countableSessionIds: string[];
};

type SummaryRpc = {
  leader_started: number;
  leader_completed: number;
  member_started: number;
  member_completed: number;
  total_with_progress: number;
};

function progressRoleLabel(slugs: string[]): string {
  if (!slugs.length) return "—";
  const set = new Set(slugs);
  if (set.has("local_leader")) return "Local leader";
  if (set.has("member")) return "Member";
  if (set.has("super_admin")) return "Super admin";
  if (set.has("admin")) return "Administrator";
  return [...set]
    .sort()
    .map((s) =>
      s
        .split("_")
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(" ")
    )
    .join(", ");
}

export async function loadCourseProgressSummary(
  admin: SupabaseClient,
  course: { id: string; title: string }
): Promise<CourseProgressSummary | null> {
  const { data: sessions } = await admin
    .from("course_sessions")
    .select("id, sort_order")
    .eq("course_id", course.id)
    .order("sort_order", { ascending: true });
  const sessionRows = sessions ?? [];
  const sessionIds = sessionRows.map((s) => s.id as string);
  if (!sessionIds.length) return null;

  const elementsBySession = new Map<string, SessionElementTypeRow[]>();
  const { data: elRows } = await admin
    .from("course_elements")
    .select("id, session_id, element_type")
    .in("session_id", sessionIds);
  const quizIds: string[] = [];
  for (const row of elRows ?? []) {
    const sid = row.session_id as string;
    const list = elementsBySession.get(sid) ?? [];
    list.push({ element_type: row.element_type as string });
    elementsBySession.set(sid, list);
    if (row.element_type === "quiz") quizIds.push(row.id as string);
  }

  const countableSessionIds = filterCountableSessionIds(sessionRows, elementsBySession);
  if (!countableSessionIds.length) return null;

  const { data, error } = await admin.rpc("course_progress_role_summary", {
    p_session_ids: countableSessionIds,
    p_required: countableSessionIds.length,
  });
  if (error) throw new Error(error.message);
  const summary = ((data ?? []) as SummaryRpc[])[0];
  const leaderStarted = summary?.leader_started ?? 0;
  const memberStarted = summary?.member_started ?? 0;
  const leaderCompleted = summary?.leader_completed ?? 0;
  const memberCompleted = summary?.member_completed ?? 0;

  return {
    countableSessionIds,
    quizIds,
    totalSessions: countableSessionIds.length,
    quizOnlySessionCount: sessionRows.filter((s) =>
      isQuizOnlySession(elementsBySession.get(s.id as string) ?? [])
    ).length,
    totalWithProgress: summary?.total_with_progress ?? 0,
    memberLeaderTotal: leaderStarted + memberStarted,
    completionRow: {
      courseId: course.id,
      title: course.title,
      totalSessions: countableSessionIds.length,
      leaderStarted,
      leaderCompleted,
      memberStarted,
      memberCompleted,
      leaderPercent: leaderStarted > 0 ? Math.round((leaderCompleted / leaderStarted) * 100) : 0,
      memberPercent: memberStarted > 0 ? Math.round((memberCompleted / memberStarted) * 100) : 0,
    },
  };
}

type PageRpc = {
  user_id: string | null;
  done_count: number | null;
  total_count: number | string | null;
};

export async function loadCourseProgressPage(args: {
  admin: SupabaseClient;
  sessionIds: string[];
  quizIds: string[];
  totalSessions: number;
  page: number;
  perPage: number;
  q: string;
  role: string;
  chapterId: string | null;
  state: string | null;
  sort: string;
  ascending: boolean;
}): Promise<{ rows: CourseProgressRow[]; total: number }> {
  const { data, error } = await args.admin.rpc("list_course_progress_users", {
    p_session_ids: args.sessionIds,
    p_limit: args.perPage,
    p_offset: args.page * args.perPage,
    p_q: args.q.length >= 2 ? args.q : null,
    p_role: args.role,
    p_chapter_id: args.chapterId,
    p_state: args.state,
    p_sort: args.sort,
    p_asc: args.ascending,
  });
  if (error) throw new Error(error.message);

  const rpcRows = ((data ?? []) as PageRpc[]).filter((row) => row.user_id);
  const total = Number((data?.[0] as PageRpc | undefined)?.total_count ?? 0);
  const userIds = rpcRows.map((row) => row.user_id as string);
  if (!userIds.length) return { rows: [], total };

  const [duRows, profileRows, roleByUser] = await Promise.all([
    listDashboardUsersByIds(args.admin, userIds),
    listProfilesByIds(args.admin, userIds),
    listRoleNamesByUserIds(args.admin, userIds),
  ]);

  const duById = new Map(duRows.map((u) => [u.id, u]));
  const profileById = new Map(profileRows.map((p) => [p.id, p]));

  const quizByUser = new Map<string, { best: number; max: number }>();
  if (args.quizIds.length) {
    const { data: quizRows, error: quizErr } = await args.admin
      .from("course_quiz_results")
      .select("user_id, score, max_score")
      .in("element_id", args.quizIds)
      .in("user_id", userIds);
    if (quizErr) throw new Error(quizErr.message);
    for (const r of quizRows ?? []) {
      const uid = r.user_id as string;
      const score = Number(r.score);
      const max = Number(r.max_score);
      const cur = quizByUser.get(uid);
      if (!cur || score > cur.best) quizByUser.set(uid, { best: score, max });
    }
  }

  const doneByUser = new Map(rpcRows.map((row) => [row.user_id as string, row.done_count ?? 0]));
  const rows = userIds.map((uid) => {
    const du = duById.get(uid);
    const profile = profileById.get(uid);
    const slugs = roleByUser.get(uid) ?? [];
    const done = doneByUser.get(uid) ?? 0;
    const label =
      du?.display_name?.trim() ||
      [du?.first_name, du?.last_name].filter(Boolean).join(" ").trim() ||
      du?.email ||
      uid;
    return {
      uid,
      label,
      avatarUrl: profile?.avatar_url ?? null,
      city: preferNonEmptyAddr(profile?.city, du?.city),
      state: preferNonEmptyAddr(profile?.state, du?.state),
      primaryChapterId: profile?.primary_chapter_id ?? du?.primary_chapter_id ?? null,
      roleLabel: progressRoleLabel(slugs),
      roleBucket: progressRoleBucketFromSlugs(slugs),
      graduateBadge:
        args.totalSessions > 0 && done >= args.totalSessions ? graduateBadgeRoleFromRoles(slugs) : null,
      showAdminCrown: slugs.includes("admin") || slugs.includes("super_admin"),
      done,
      quiz: quizByUser.get(uid) ?? null,
    };
  });

  return { rows, total };
}
