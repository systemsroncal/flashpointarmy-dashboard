import { loadUserRoleNames } from "@/lib/auth/user-roles";
import type { SupabaseClient } from "@supabase/supabase-js";

const STAFF_ROLES = ["super_admin", "admin", "sub_admin"] as const;

/**
 * Switch member ↔ local_leader with the service-role client.
 * `assign_invited_user_primary_role` checks `auth.uid()` and raises
 * "not authenticated" when called without a user session (this path).
 * Staff roles are never removed here.
 */
async function assignCommunityRoleDirect(
  admin: SupabaseClient,
  userId: string,
  targetRole: "member" | "local_leader"
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data: roleRows, error: roleErr } = await admin
    .from("roles")
    .select("id, name")
    .in("name", ["member", "local_leader"]);
  if (roleErr) return { ok: false, error: roleErr.message || "Could not load roles." };

  const rows = (roleRows ?? []) as { id: string; name: string }[];
  const target = rows.find((r) => r.name === targetRole);
  const other = rows.find((r) => r.name !== targetRole);
  if (!target?.id) return { ok: false, error: "role not found" };

  if (other?.id) {
    const { error: delErr } = await admin
      .from("user_roles")
      .delete()
      .eq("user_id", userId)
      .eq("role_id", other.id);
    if (delErr) return { ok: false, error: delErr.message || "Could not update platform role." };
  }

  const { data: existing, error: existingErr } = await admin
    .from("user_roles")
    .select("role_id")
    .eq("user_id", userId)
    .eq("role_id", target.id)
    .maybeSingle();
  if (existingErr) return { ok: false, error: existingErr.message || "Could not update platform role." };
  if (existing) return { ok: true };

  const { error: insErr } = await admin
    .from("user_roles")
    .insert({ user_id: userId, role_id: target.id });
  if (insErr && insErr.code !== "23505") {
    return { ok: false, error: insErr.message || "Could not update platform role." };
  }
  return { ok: true };
}

async function syncChapterLeaderLink(
  admin: SupabaseClient,
  userId: string,
  targetRole: "member" | "local_leader"
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data: prof } = await admin
    .from("profiles")
    .select("primary_chapter_id")
    .eq("id", userId)
    .maybeSingle();
  const chapterId = (prof as { primary_chapter_id?: string | null } | null)?.primary_chapter_id ?? null;
  if (!chapterId) return { ok: true };

  if (targetRole === "local_leader") {
    const { error: clErr } = await admin.from("chapter_leaders").upsert(
      { chapter_id: chapterId, user_id: userId },
      { onConflict: "chapter_id,user_id" }
    );
    if (clErr) {
      return { ok: false, error: clErr.message || "Role updated but chapter leader link failed." };
    }
  } else {
    await admin.from("chapter_leaders").delete().eq("chapter_id", chapterId).eq("user_id", userId);
  }
  return { ok: true };
}

async function userHasAnyApprovedGroupLeaderSeat(
  admin: SupabaseClient,
  userId: string
): Promise<boolean> {
  const { count, error } = await admin
    .from("mobilize_group_members")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("member_role", "leader")
    .eq("membership_status", "approved");
  if (error) return true;
  return (count ?? 0) > 0;
}

/**
 * Keep People directory in sync: Mobilize group leaders appear under Leaders, not Members.
 */
export async function syncPlatformRoleForMobilizeGroupLeader(
  admin: SupabaseClient,
  userId: string,
  nextMemberRole: "leader" | "member"
): Promise<{ ok: true } | { ok: false; error: string }> {
  const roleNames = await loadUserRoleNames(admin, userId);
  // Admins stay admins. Do not rewrite their registration when they are also a group leader.
  if (STAFF_ROLES.some((role) => roleNames.includes(role))) {
    return { ok: true };
  }

  let targetRole: "member" | "local_leader";
  if (nextMemberRole === "leader") {
    targetRole = "local_leader";
  } else {
    const stillLeader = await userHasAnyApprovedGroupLeaderSeat(admin, userId);
    if (stillLeader) return { ok: true };
    if (!roleNames.includes("local_leader")) return { ok: true };
    targetRole = "member";
  }

  // Already registered as a local leader (for example via the public leader form).
  // Leave that registration in place; only the group seat and terms need to change.
  if (targetRole === "local_leader" && roleNames.includes("local_leader")) {
    return syncChapterLeaderLink(admin, userId, "local_leader");
  }

  if (targetRole === "local_leader" && !roleNames.includes("member") && !roleNames.includes("local_leader")) {
    return { ok: true };
  }

  if (targetRole === "member" && !roleNames.includes("local_leader")) {
    return { ok: true };
  }

  const assigned = await assignCommunityRoleDirect(admin, userId, targetRole);
  if (!assigned.ok) return assigned;
  return syncChapterLeaderLink(admin, userId, targetRole);
}