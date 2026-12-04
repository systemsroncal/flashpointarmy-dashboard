import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/server-session";
import { isProtectedSuperAdminUserId } from "@/lib/auth/protected-super-admin";
import { isSuperAdminUser, loadUserRoleNames } from "@/lib/auth/user-roles";
import { applyMobilizeAutoFollowForUser } from "@/lib/mobilize/auto-follow";
import { createAdminClient } from "@/utils/supabase/admin";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const ASSIGNABLE_ROLES = ["member", "local_leader", "admin", "sub_admin", "super_admin"] as const;
type AssignableRole = (typeof ASSIGNABLE_ROLES)[number];

function isAssignableRole(value: unknown): value is AssignableRole {
  return typeof value === "string" && (ASSIGNABLE_ROLES as readonly string[]).includes(value);
}

export async function POST(
  req: Request,
  context: { params: Promise<{ userId: string }> }
) {
  const { userId } = await context.params;
  if (!UUID_RE.test(userId)) {
    return NextResponse.json({ error: "Invalid user id." }, { status: 400 });
  }

  const authResult = await requireApiAuth();
  if ("response" in authResult) {
    return NextResponse.json(
      { error: "Your session is missing or expired. Sign in again, then change the role." },
      { status: 401 }
    );
  }
  const { supabase, user } = authResult;

  const callerRoles = await loadUserRoleNames(supabase, user.id);
  if (!isSuperAdminUser(callerRoles)) {
    return NextResponse.json(
      { error: "Only a super administrator can change a user's role." },
      { status: 403 }
    );
  }

  if (user.id === userId) {
    return NextResponse.json(
      { error: "You cannot change your own role from this table." },
      { status: 400 }
    );
  }

  if (isProtectedSuperAdminUserId(userId)) {
    return NextResponse.json(
      { error: "This account is permanently locked as super administrator." },
      { status: 403 }
    );
  }

  let roleName: AssignableRole;
  try {
    const body = (await req.json()) as { roleName?: unknown };
    if (!isAssignableRole(body.roleName)) {
      return NextResponse.json(
        {
          error:
            "Choose Member, Local leader, Administrator, Sub administrator, or Super administrator.",
        },
        { status: 400 }
      );
    }
    roleName = body.roleName;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  try {
    const admin = createAdminClient();
    const { data: roleRows, error: rolesErr } = await admin
      .from("roles")
      .select("id, name")
      .in("name", [...ASSIGNABLE_ROLES]);
    if (rolesErr) {
      return NextResponse.json(
        { error: rolesErr.message || "Could not load roles." },
        { status: 500 }
      );
    }

    const byName = new Map(
      ((roleRows ?? []) as { id: string; name: string }[]).map((row) => [row.name, row.id])
    );
    const targetRoleId = byName.get(roleName);
    if (!targetRoleId) {
      return NextResponse.json(
        { error: `The ${roleName.replace(/_/g, " ")} role is not set up in the database.` },
        { status: 500 }
      );
    }

    const { error: insErr } = await admin.from("user_roles").upsert(
      { user_id: userId, role_id: targetRoleId },
      { onConflict: "user_id,role_id" }
    );
    if (insErr) {
      return NextResponse.json(
        { error: insErr.message || "Could not assign that role." },
        { status: 500 }
      );
    }

    for (const name of ASSIGNABLE_ROLES) {
      if (name === roleName) continue;
      const roleId = byName.get(name);
      if (!roleId) continue;
      const { error: delErr } = await admin
        .from("user_roles")
        .delete()
        .eq("user_id", userId)
        .eq("role_id", roleId);
      if (delErr) {
        return NextResponse.json(
          { error: delErr.message || "The new role was added, but the previous role could not be removed." },
          { status: 500 }
        );
      }
    }

    const { data: prof } = await admin
      .from("profiles")
      .select("primary_chapter_id")
      .eq("id", userId)
      .maybeSingle();
    const chapterId =
      (prof as { primary_chapter_id?: string | null } | null)?.primary_chapter_id ?? null;

    if (roleName === "local_leader" && chapterId) {
      const { error: linkErr } = await admin.from("chapter_leaders").upsert(
        { chapter_id: chapterId, user_id: userId },
        { onConflict: "chapter_id,user_id" }
      );
      if (linkErr) {
        return NextResponse.json(
          {
            error:
              linkErr.message ||
              "The role was updated, but the user could not be linked to their primary chapter.",
          },
          { status: 500 }
        );
      }
    } else if (roleName === "member" && chapterId) {
      await admin.from("chapter_leaders").delete().eq("chapter_id", chapterId).eq("user_id", userId);
    }

    try {
      await applyMobilizeAutoFollowForUser(admin, userId);
    } catch {
      /* role change already saved */
    }

    const role_names = await loadUserRoleNames(admin, userId);
    return NextResponse.json({ ok: true, role_names });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Server error.";
    if (msg.includes("SUPABASE_SERVICE_ROLE_KEY")) {
      return NextResponse.json(
        { error: "The server is missing the service role key, so roles cannot be changed." },
        { status: 503 }
      );
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
