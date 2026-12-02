import { CommunitySection } from "@/components/dashboard/community/CommunitySection";
import { MODULE_SLUGS } from "@/config/modules";
import { canAccessPeopleLeaders } from "@/lib/auth/people-section-access";
import { isChapterStaffRole, loadUserRoleNames } from "@/lib/auth/user-roles";
import { isNavModuleAllowedForRoles } from "@/lib/auth/nav-access";
import { loadModulePermissions } from "@/lib/auth/load-permissions";
import { can } from "@/types/permissions";
import { hasSupabaseAdminEnv } from "@/utils/supabase/admin";
import { Paper, Typography } from "@mui/material";
import { requireServerUser } from "@/lib/auth/server-session";
import { redirect } from "next/navigation";

export default async function LeadersPageContent() {
  const { supabase, user } = await requireServerUser();

  const permissions = await loadModulePermissions(supabase, user.id);
  const roles = await loadUserRoleNames(supabase, user.id);

  if (!canAccessPeopleLeaders(roles, permissions)) {
    redirect("/dashboard");
  }

  if (
    !isNavModuleAllowedForRoles(MODULE_SLUGS.leaders, roles) ||
    !can(permissions, MODULE_SLUGS.leaders, "read")
  ) {
    return (
      <Paper sx={{ p: 3, bgcolor: "rgba(0,0,0,0.45)" }}>
        <Typography color="error">You do not have access to Leaders.</Typography>
      </Paper>
    );
  }

  const chapterStaff = isChapterStaffRole(roles);
  const isSuperAdmin = roles.includes("super_admin");
  const isLocalLeader = roles.includes("local_leader");
  const create = can(permissions, MODULE_SLUGS.leaders, "create") && chapterStaff;
  const updatePerm = can(permissions, MODULE_SLUGS.leaders, "update") && chapterStaff;
  const deletePerm = can(permissions, MODULE_SLUGS.leaders, "delete") && chapterStaff;

  const { data: profile } = await supabase
    .from("profiles")
    .select("primary_chapter_id")
    .eq("id", user.id)
    .maybeSingle();

  const localChapterId = profile?.primary_chapter_id ?? null;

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

  type ChapterRow = {
    id: string;
    name: string;
    city: string | null;
    state: string;
    zip_code: string | null;
    address_line?: string | null;
  };

  let chapterOptions: ChapterRow[] = [];
  try {
    const { data: allCh } = await supabase
      .from("chapters")
      .select("id, name, city, state, zip_code, address_line")
      .order("name");
    if (chapterStaff || !isLocalLeader) {
      chapterOptions = (allCh ?? []) as ChapterRow[];
    } else if (localChapterId) {
      chapterOptions = ((allCh ?? []) as ChapterRow[]).filter((c) => c.id === localChapterId);
    }
  } catch {
    chapterOptions = [];
  }

  const subtitle =
    chapterStaff || !isLocalLeader
      ? "Users with the Local leader role."
      : "Local leaders assigned to your primary chapter.";

  return (
    <CommunitySection
      variant="leaders"
      initialUsers={[]}
      chapterOptions={chapterOptions}
      canCreate={create}
      canUpdate={updatePerm}
      canDelete={deletePerm}
      currentUserId={user.id}
      elevated={chapterStaff}
      isLocalLeader={isLocalLeader}
      localChapterId={localChapterId}
      subtitle={subtitle}
      isSuperAdmin={isSuperAdmin}
    />
  );
}
