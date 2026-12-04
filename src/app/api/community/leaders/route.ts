import { NextResponse } from "next/server";
import { MODULE_SLUGS } from "@/config/modules";
import { listRoleNamesByUserIds, preferNonEmptyAddr } from "@/lib/admin/dashboard-user-queries";
import { loadModulePermissions } from "@/lib/auth/load-permissions";
import { canAccessPeopleLeaders } from "@/lib/auth/people-section-access";
import { requireApiAuth } from "@/lib/auth/server-session";
import { isChapterStaffRole, loadUserRoleNames } from "@/lib/auth/user-roles";
import { parseCommunityMemberRemoteSortKey, parseCommunityMemberSortAscending } from "@/lib/community/community-table-sort";
import { loadTrainingGraduateBadgesForUsers } from "@/lib/courses/course-completion";
import { leaderTermsAcceptanceIsCurrent } from "@/lib/mobilize/group-leader-terms";
import { can } from "@/types/permissions";
import { createAdminClient } from "@/utils/supabase/admin";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type LeaderRpcRow = {
  id: string | null;
  email: string | null;
  phone: string | null;
  display_name: string | null;
  created_at: string | null;
  first_name: string | null;
  last_name: string | null;
  primary_chapter_id: string | null;
  address_line: string | null;
  city: string | null;
  state: string | null;
  zip_code: string | null;
  total_count: number | string | null;
};

/** Assigned Mobilize group leaders only. Registered leaders with no group seat stay unset. */
async function loadGroupLeaderTermsStatus(
  admin: ReturnType<typeof createAdminClient>,
  userIds: string[]
): Promise<Map<string, "accepted" | "pending">> {
  const status = new Map<string, "accepted" | "pending">();
  if (!userIds.length) return status;

  const { data, error } = await admin
    .from("mobilize_group_members")
    .select("user_id, leader_terms_accepted_at, leader_terms_version")
    .in("user_id", userIds)
    .eq("member_role", "leader")
    .eq("membership_status", "approved");
  if (error || !data) return status;

  for (const row of data as {
    user_id: string;
    leader_terms_accepted_at: string | null;
    leader_terms_version: number | null;
  }[]) {
    const accepted = leaderTermsAcceptanceIsCurrent(
      row.leader_terms_accepted_at,
      row.leader_terms_version
    );
    const current = status.get(row.user_id);
    if (!accepted || current === "pending") {
      status.set(row.user_id, "pending");
    } else if (!current) {
      status.set(row.user_id, "accepted");
    }
  }
  return status;
}

function sortColumn(sort: string): string {
  switch (sort) {
    case "email":
    case "phone":
    case "first_name":
    case "last_name":
    case "display_name":
      return sort;
    default:
      return "created_at";
  }
}

export async function GET(req: Request) {
  const authResult = await requireApiAuth();
  if ("response" in authResult) return authResult.response;
  const { supabase, user } = authResult;

  const permissions = await loadModulePermissions(supabase, user.id);
  const roles = await loadUserRoleNames(supabase, user.id);
  if (
    !canAccessPeopleLeaders(roles, permissions) ||
    !can(permissions, MODULE_SLUGS.leaders, "read")
  ) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const url = new URL(req.url);
  const page = Math.max(0, Number(url.searchParams.get("page") || 0));
  const perPage = Math.min(200, Math.max(1, Number(url.searchParams.get("perPage") || 20)));
  const chapterParam = url.searchParams.get("chapterId") || "all";
  const stateFilter = (url.searchParams.get("state") || "all").trim().toUpperCase();
  const q = (url.searchParams.get("q") || "").trim();
  const autocomplete = url.searchParams.get("autocomplete") === "1";
  const sortKey = parseCommunityMemberRemoteSortKey(url.searchParams.get("sort"));
  const sortAsc = parseCommunityMemberSortAscending(url.searchParams.get("order"));

  const chapterStaff = isChapterStaffRole(roles);
  const isLocalLeader = roles.includes("local_leader");
  const { data: profile } = await supabase
    .from("profiles")
    .select("primary_chapter_id")
    .eq("id", user.id)
    .maybeSingle();
  const localChapterId = (profile?.primary_chapter_id as string | null) ?? null;

  let chapterId: string | null = null;
  if (!chapterStaff && isLocalLeader && localChapterId) {
    chapterId = localChapterId;
  } else if (chapterParam !== "all" && UUID_RE.test(chapterParam)) {
    chapterId = chapterParam;
  }

  const admin = createAdminClient();
  const limit = autocomplete ? 20 : perPage;
  const offset = autocomplete ? 0 : page * perPage;

  const { data, error } = await admin.rpc("list_local_leaders", {
    p_limit: limit,
    p_offset: offset,
    p_q: q.length >= 2 ? q : null,
    p_chapter_id: chapterId,
    p_state: chapterId || stateFilter === "ALL" ? null : stateFilter,
    p_sort: sortColumn(sortKey),
    p_asc: sortAsc,
    p_include_user: !chapterStaff && isLocalLeader ? user.id : null,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  const rpcRows = ((data ?? []) as LeaderRpcRow[]).filter((row) => row.id);
  const total = Number((data?.[0] as LeaderRpcRow | undefined)?.total_count ?? 0);

  if (autocomplete) {
    if (q.length < 2) return NextResponse.json({ options: [] });
    const options = rpcRows.map((row) => {
      const full =
        `${row.first_name ?? ""} ${row.last_name ?? ""}`.trim() ||
        row.display_name ||
        row.email ||
        "Leader";
      return { id: row.id as string, label: `${full} — ${row.email ?? ""}` };
    });
    return NextResponse.json({ options });
  }

  const userIds = rpcRows.map((row) => row.id as string);
  const { data: profileRows, error: profileErr } = userIds.length
    ? await admin
        .from("profiles")
        .select(
          "id, avatar_url, phone, address_line, city, state, zip_code, date_of_birth, gender, verified_at, local_leader_verified, primary_chapter_id"
        )
        .in("id", userIds)
    : { data: [], error: null };
  if (profileErr) {
    return NextResponse.json({ error: profileErr.message }, { status: 400 });
  }

  const profileById = new Map(
    (profileRows ?? []).map((p) => [String((p as { id: string }).id), p as Record<string, unknown>])
  );
  const roleByUser = await listRoleNamesByUserIds(admin, userIds);
  const badges = await loadTrainingGraduateBadgesForUsers(admin, userIds);
  const groupLeaderTerms = await loadGroupLeaderTermsStatus(admin, userIds);

  const rows = rpcRows.map((u) => {
    const p = profileById.get(u.id as string);
    return {
      id: u.id,
      email: u.email,
      phone: preferNonEmptyAddr(p?.phone as string | null, u.phone),
      display_name: u.display_name,
      created_at: u.created_at,
      first_name: u.first_name,
      last_name: u.last_name,
      primary_chapter_id: (p?.primary_chapter_id as string | null) ?? u.primary_chapter_id,
      address_line: preferNonEmptyAddr(p?.address_line as string | null, u.address_line),
      city: preferNonEmptyAddr(p?.city as string | null, u.city),
      state: preferNonEmptyAddr(p?.state as string | null, u.state),
      zip_code: preferNonEmptyAddr(p?.zip_code as string | null, u.zip_code),
      avatar_url: (p?.avatar_url as string | null) ?? null,
      date_of_birth: (p?.date_of_birth as string | null) ?? null,
      gender: (p?.gender as string | null) ?? null,
      verified_at: (p?.verified_at as string | null) ?? null,
      local_leader_verified: Boolean(p?.local_leader_verified),
      role_names: (roleByUser.get(u.id as string) ?? ["local_leader"]).sort(),
      training_graduate_badge: badges.get(u.id as string) ?? null,
      group_leader_terms: groupLeaderTerms.get(u.id as string) ?? null,
    };
  });

  return NextResponse.json({ rows, total, page, perPage });
}
