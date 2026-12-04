import { loadUserRoleNames } from "@/lib/auth/user-roles";
import { applyMobilizeGroupOwnerAndLeaders } from "@/lib/mobilize/sync-group-leaders";
import { approvePendingMembersForOpenGroup } from "@/lib/mobilize/join-group-membership";
import { syncEnrollmentWithListedVisibility } from "@/lib/mobilize/chapter-subgroup";
import { NextResponse } from "next/server";
import { explainGroupLeaderError } from "@/lib/mobilize/explain-group-leader-error";
import { requireMobilizeRead } from "@/lib/mobilize/mobilize-api";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  const auth = await requireMobilizeRead();
  if (auth instanceof NextResponse) return auth;
  const { id } = await ctx.params;

  const { data: group, error: gErr } = await auth.admin
    .from("mobilize_groups")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (gErr || !group) {
    return NextResponse.json({ error: "Group not found." }, { status: 404 });
  }

  const { data: myMembership } = await auth.admin
    .from("mobilize_group_members")
    .select("*")
    .eq("group_id", id)
    .eq("user_id", auth.userId)
    .maybeSingle();

  const { count: approvedMemberCount } = await auth.admin
    .from("mobilize_group_members")
    .select("id", { count: "exact", head: true })
    .eq("group_id", id)
    .eq("membership_status", "approved");

  return NextResponse.json({
    group,
    membership: myMembership ?? null,
    approved_member_count: approvedMemberCount ?? 0,
  });
}

export async function PATCH(req: Request, ctx: Ctx) {
  const auth = await requireMobilizeRead();
  if (auth instanceof NextResponse) return auth;
  const { id } = await ctx.params;

  const { data: group } = await auth.admin
    .from("mobilize_groups")
    .select("created_by, visibility, enrollment_mode")
    .eq("id", id)
    .maybeSingle();
  if (!group) return NextResponse.json({ error: "Not found." }, { status: 404 });

  const roleNames = await loadUserRoleNames(auth.admin, auth.userId);
  const isSuperAdmin = roleNames.includes("super_admin");

  const { data: leader } = await auth.admin
    .from("mobilize_group_members")
    .select("member_role")
    .eq("group_id", id)
    .eq("user_id", auth.userId)
    .eq("membership_status", "approved")
    .maybeSingle();

  const isLeader = leader?.member_role === "leader";
  const isCreator = group.created_by === auth.userId;
  if (!isLeader && !isCreator && !isSuperAdmin) {
    return NextResponse.json(
      {
        error:
          "Only a group leader, the group owner, or a super admin can edit this group and its leaders.",
      },
      { status: 403 }
    );
  }

  const body = (await req.json()) as Record<string, unknown>;
  const patch: Record<string, unknown> = {};
  const allowed = [
    "name",
    "group_type",
    "description",
    "address",
    "latitude",
    "longitude",
    "visibility",
    "event_create_policy",
    "cover_image_url",
    "profile_image_url",
    "wall_post_policy",
    "resources_post_policy",
    "schedule_meeting",
    "enrollment_mode",
    "public_slug",
    "is_featured",
    "publish_status",
  ] as const;
  for (const k of allowed) {
    if (k in body) patch[k] = body[k];
  }

  const leaderUserIdsRaw = body.leader_user_ids;
  const leaderUserIds = Array.isArray(leaderUserIdsRaw)
    ? leaderUserIdsRaw.filter((x): x is string => typeof x === "string" && x.trim().length > 0)
    : undefined;

  const newOwnerId =
    isSuperAdmin && typeof body.created_by === "string" && body.created_by.trim()
      ? body.created_by.trim()
      : undefined;

  let ownershipSynced = false;
  if (isSuperAdmin && (newOwnerId || leaderUserIds?.length)) {
    if (newOwnerId) patch.created_by = newOwnerId;
    const withPrimary = new Set(leaderUserIds ?? []);
    if (newOwnerId) withPrimary.add(newOwnerId);
    try {
      await applyMobilizeGroupOwnerAndLeaders(auth.admin, id, {
        previousCreatedBy: String(group.created_by),
        newCreatedBy: newOwnerId,
        leaderUserIds: [...withPrimary],
      });
      ownershipSynced = true;
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Failed to sync group administrators.";
      return NextResponse.json({ error: explainGroupLeaderError(msg) }, { status: 400 });
    }
  }
  if ("visibility" in patch) {
    patch.visibility = patch.visibility === "private" ? "private" : "public";
  }
  if ("wall_post_policy" in patch) {
    patch.wall_post_policy =
      patch.wall_post_policy === "leaders_only" ? "leaders_only" : "all_approved";
  }
  if ("resources_post_policy" in patch) {
    patch.resources_post_policy =
      patch.resources_post_policy === "leaders_only" ? "leaders_only" : "all_approved";
  }
  if ("cover_image_url" in patch) {
    const u = patch.cover_image_url;
    patch.cover_image_url =
      u == null || String(u).trim() === "" ? null : String(u).trim();
  }
  if ("profile_image_url" in patch) {
    const u = patch.profile_image_url;
    patch.profile_image_url =
      u == null || String(u).trim() === "" ? null : String(u).trim();
  }
  if ("enrollment_mode" in patch) {
    const mode = String(patch.enrollment_mode ?? "");
    if (
      mode !== "request_to_join" &&
      mode !== "open_signup" &&
      mode !== "closed" &&
      mode !== "auto_closed"
    ) {
      return NextResponse.json({ error: "Invalid enrollment_mode." }, { status: 400 });
    }
    patch.enrollment_mode = mode;
  }

  const nextVisibility =
    "visibility" in patch ? String(patch.visibility) : String(group.visibility ?? "public");
  const nextEnrollment =
    "enrollment_mode" in patch
      ? String(patch.enrollment_mode)
      : String(group.enrollment_mode ?? "request_to_join");
  const syncedEnrollment = syncEnrollmentWithListedVisibility(nextVisibility, nextEnrollment);
  if (syncedEnrollment !== nextEnrollment) {
    patch.enrollment_mode = syncedEnrollment;
  }

  if (isSuperAdmin && "parent_group_id" in body) {
    const rawParent = body.parent_group_id;
    const parentId =
      rawParent == null || String(rawParent).trim() === ""
        ? null
        : String(rawParent).trim();
    if (!parentId) {
      return NextResponse.json(
        { error: "A group must belong to a chapter (parent_group_id required)." },
        { status: 400 }
      );
    }
    if (parentId === id) {
      return NextResponse.json({ error: "A group cannot be its own parent." }, { status: 400 });
    }
    const { data: parent } = await auth.admin
      .from("mobilize_groups")
      .select("id, parent_group_id")
      .eq("id", parentId)
      .maybeSingle();
    if (!parent || parent.parent_group_id != null) {
      return NextResponse.json(
        { error: "parent_group_id must reference a Mobilize chapter (top-level group)." },
        { status: 400 }
      );
    }
    patch.parent_group_id = parentId;
  }

  if ("schedule_meeting" in patch) {
    const s = patch.schedule_meeting;
    patch.schedule_meeting =
      s == null || String(s).trim() === "" ? null : String(s).trim();
  }
  if ("is_featured" in patch) {
    const canSetFeatured =
      isSuperAdmin || auth.roleNames.includes("admin");
    if (!canSetFeatured) {
      delete patch.is_featured;
    } else {
      const { data: current } = await auth.admin
        .from("mobilize_groups")
        .select("parent_group_id")
        .eq("id", id)
        .maybeSingle();
      // Only subgroups can be featured; chapters cannot.
      patch.is_featured =
        current?.parent_group_id != null ? patch.is_featured === true : false;
    }
  }
  if ("publish_status" in patch) {
    patch.publish_status = patch.publish_status === "draft" ? "draft" : "published";
  }
  if (Object.keys(patch).length === 0) {
    if (!ownershipSynced) {
      return NextResponse.json({ error: "No valid fields." }, { status: 400 });
    }
    const { data, error: fetchErr } = await auth.admin
      .from("mobilize_groups")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (fetchErr || !data) {
      return NextResponse.json({ error: fetchErr?.message ?? "Not found." }, { status: 500 });
    }
    return NextResponse.json({ group: data });
  }

  const { data, error } = await auth.admin.from("mobilize_groups").update(patch).eq("id", id).select("*").single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  await approvePendingMembersForOpenGroup(auth.admin, {
    id,
    visibility: String(data.visibility ?? nextVisibility),
    enrollment_mode: String(data.enrollment_mode ?? syncedEnrollment),
  });
  return NextResponse.json({ group: data });
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const auth = await requireMobilizeRead();
  if (auth instanceof NextResponse) return auth;
  const { id } = await ctx.params;

  const { data: group } = await auth.admin.from("mobilize_groups").select("created_by").eq("id", id).maybeSingle();
  if (!group) return NextResponse.json({ error: "Not found." }, { status: 404 });
  if (group.created_by !== auth.userId) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const { error } = await auth.admin.from("mobilize_groups").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
