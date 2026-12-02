import { CourseProgressPageClient } from "@/components/dashboard/courses/CourseProgressPageClient";
import { MODULE_SLUGS } from "@/config/modules";
import { isChapterStaffRole, isSuperAdminUser, loadUserRoleNames } from "@/lib/auth/user-roles";
import { loadModulePermissions } from "@/lib/auth/load-permissions";
import { can } from "@/types/permissions";
import { createAdminClient, hasSupabaseAdminEnv } from "@/utils/supabase/admin";
import { requireServerUser } from "@/lib/auth/server-session";
import { loadCourseProgressSummary } from "@/lib/courses/load-course-progress-page";
import { notFound } from "next/navigation";
import Link from "next/link";
import { Paper, Typography } from "@mui/material";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default async function ProgressPageContent({ courseId }: { courseId: string }) {
  if (!UUID_RE.test(courseId)) notFound();

  const { supabase, user } = await requireServerUser();

  const permissions = await loadModulePermissions(supabase, user.id);
  if (!can(permissions, MODULE_SLUGS.courses, "read")) {
    return (
      <Paper sx={{ p: 3, bgcolor: "rgba(0,0,0,0.45)" }}>
        <Typography color="error">You do not have access.</Typography>
      </Paper>
    );
  }

  const roleNames = await loadUserRoleNames(supabase, user.id);
  const isSuperAdmin = isSuperAdminUser(roleNames);
  const canLinkPersonProfile = isChapterStaffRole(roleNames);

  const { data: course } = await supabase
    .from("courses")
    .select("id, title, slug, applies_grades")
    .eq("id", courseId)
    .maybeSingle();
  if (!course) notFound();

  if (!hasSupabaseAdminEnv()) {
    return (
      <Paper sx={{ p: 3, bgcolor: "rgba(0,0,0,0.45)" }}>
        <Typography color="error">
          This page needs the Supabase service role on the server. Set{" "}
          <code>SUPABASE_SERVICE_ROLE_KEY</code> and <code>NEXT_PUBLIC_SUPABASE_URL</code> in{" "}
          <code>.env.production</code>, then restart the app.
        </Typography>
      </Paper>
    );
  }

  const admin = createAdminClient();
  const { count: totalRegisteredUsers } = await admin
    .from("dashboard_users")
    .select("id", { count: "exact", head: true });

  const summary = await loadCourseProgressSummary(admin, {
    id: courseId,
    title: course.title as string,
  });
  if (!summary) {
    return (
      <Paper sx={{ p: 2, bgcolor: "rgba(0,0,0,0.45)" }}>
        <Typography>No sessions in this course.</Typography>
        <Link href={`/dashboard/courses/${courseId}/edit`}>Edit course</Link>
      </Paper>
    );
  }

  const { data: chapterRows } = await supabase
    .from("chapters")
    .select("id, name, city, state, zip_code, address_line")
    .order("name");

  return (
    <CourseProgressPageClient
      courseTitle={course.title as string}
      courseSlug={course.slug as string}
      courseId={courseId}
      rows={[]}
      chapterOptions={
        (chapterRows ?? []) as Array<{
          id: string;
          name: string;
          city: string | null;
          state: string;
          zip_code: string | null;
          address_line: string | null;
        }>
      }
      totalSessions={summary.totalSessions}
      quizOnlySessionCount={summary.quizOnlySessionCount}
      quizCount={summary.quizIds.length}
      appliesGrades={Boolean(course.applies_grades)}
      completionRow={summary.completionRow}
      totalRegisteredUsers={totalRegisteredUsers ?? 0}
      totalWithProgress={summary.totalWithProgress}
      memberLeaderTotal={summary.memberLeaderTotal}
      remote
      isSuperAdmin={isSuperAdmin}
      linkToPersonProfile={canLinkPersonProfile}
    />
  );
}
