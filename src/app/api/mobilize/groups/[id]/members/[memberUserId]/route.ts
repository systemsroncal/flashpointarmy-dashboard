import { NextResponse } from "next/server";
import { insertGroupJoinActivity } from "@/lib/community/group-activity-feed";
import {
  canChangeMobilizeGroupMemberRole,
  canManageMobilizeGroupMembers,
} from "@/lib/mobilize/mobilize-content-access";
import { explainGroupLeaderError } from "@/lib/mobilize/explain-group-leader-error";
import { requireMobilizeRead } from "@/lib/mobilize/mobilize-api";
import { syncPlatformRoleForMobilizeGroupLeader } from "@/lib/mobilize/sync-group-leader-platform-role";
import { sendGroupLeaderAssignedEmail } from "@/lib/mail/send-group-leader-assigned-email";

type Ctx = { params: Promise<{ id: string; memberUserId: string }> };

async function loadGroupMemberAccess(
  admin: import("@supabase/supabase-js").SupabaseClient,
  groupId: string,
  userId: string,
  roleNames: string[]
) {
  const { data: group } = await admin
    .from("mobilize_groups")
    .select("created_by, parent_group_id")
    .eq("id", groupId)
    .maybeSingle();
  if (!group) {
    return { allowed: false as const, canChangeRole: false as const, group: null };
  }

  const { data: me } = await admin
    .from("mobilize_group_members")
    .select("member_role, membership_status")
    .eq("group_id", groupId)
    .eq("user_id", userId)
    .eq("membership_status", "approved")
    .maybeSingle();

  let isChapterOwner = false;
  if (group.parent_group_id) {
    const { data: chapter } = await admin
      .from("mobilize_groups")
      .select("created_by")
      .eq("id", group.parent_group_id)
      .maybeSingle();
    isChapterOwner = chapter?.created_by === userId;
  }

  const isGroupOwner = group.created_by === userId;
  const allowed = canManageMobilizeGroupMembers({
    roleNames,
    isLeader: me?.member_role === "leader",
    isGroupOwner,
    isChapterOwner,
  });

  return {
    allowed,
    canChangeRole: canChangeMobilizeGroupMemberRole({
      roleNames,
      isGroupOwner,
      isLeader: me?.member_role === "leader",
    }),
    group,
  };
}

async function deleteApprovedGroupMember(
  admin: import("@supabase/supabase-js").SupabaseClient,
  groupId: string,
  memberUserId: string
) {
  const { data: target, error: tErr } = await admin
    .from("mobilize_group_members")
    .select("member_role, membership_status")
    .eq("group_id", groupId)
    .eq("user_id", memberUserId)
    .maybeSingle();

  if (tErr || !target) {
    return { error: "Member not found.", status: 404 as const };
  }

  if (target.member_role === "leader" && target.membership_status === "approved") {
    const { data: all } = await admin
      .from("mobilize_group_members")
      .select("user_id, member_role")
      .eq("group_id", groupId)
      .eq("membership_status", "approved");

    const leaderCount =
      all?.filter((r: { member_role: string }) => r.member_role === "leader").length ?? 0;
    if (leaderCount <= 1) {
      return {
        error: "Cannot remove the last group leader. Promote another leader first.",
        status: 400 as const,
      };
    }
  }

  const { error } = await admin
    .from("mobilize_group_members")
    .delete()
    .eq("group_id", groupId)
    .eq("user_id", memberUserId);

  if (error) return { error: error.message, status: 500 as const };
  return { ok: true as const };
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const auth = await requireMobilizeRead();
  if (auth instanceof NextResponse) return auth;
  const { id, memberUserId } = await ctx.params;

  if (memberUserId === auth.userId) {
    const { data: group, error: gErr } = await auth.admin
      .from("mobilize_groups")
      .select("created_by")
      .eq("id", id)
      .maybeSingle();
    if (gErr || !group) {
      return NextResponse.json({ error: "Group not found." }, { status: 404 });
    }
    if (group.created_by === auth.userId) {
      return NextResponse.json(
        { error: "Group owners must transfer ownership before leaving." },
        { status: 400 }
      );
    }

    const result = await deleteApprovedGroupMember(auth.admin, id, auth.userId);
    if ("error" in result && !("ok" in result)) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json({ ok: true });
  }

  const access = await loadGroupMemberAccess(auth.admin, id, auth.userId, auth.roleNames);
  if (!access.allowed || !access.group) {
    return NextResponse.json(
      {
        error:
          "Only a group leader, the group owner, the chapter owner, or site staff can remove this member.",
      },
      { status: 403 }
    );
  }

  if (memberUserId === access.group.created_by) {
    return NextResponse.json({ error: "Cannot remove the primary group owner." }, { status: 400 });
  }

  const result = await deleteApprovedGroupMember(auth.admin, id, memberUserId);
  if ("error" in result && !("ok" in result)) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  return NextResponse.json({ ok: true });
}

export async function PATCH(req: Request, ctx: Ctx) {
  const auth = await requireMobilizeRead();
  if (auth instanceof NextResponse) return auth;
  const { id, memberUserId } = await ctx.params;

  const access = await loadGroupMemberAccess(auth.admin, id, auth.userId, auth.roleNames);
  if (!access.allowed) {
    return NextResponse.json(
      {
        error:
          "Only a group leader, the group owner, the chapter owner, or site staff can change this person's group role.",
      },
      { status: 403 }
    );
  }

  const body = (await req.json()) as {
    membership_status?: string;
    member_role?: string;
  };

  if (body.member_role === "leader" || body.member_role === "member") {
    if (!access.canChangeRole) {
      return NextResponse.json(
        { error: "Only group leaders, the group owner, or site staff can change group roles." },
        { status: 403 }
      );
    }

    const { data: target, error: tErr } = await auth.admin
      .from("mobilize_group_members")
      .select("member_role, membership_status")
      .eq("group_id", id)
      .eq("user_id", memberUserId)
      .maybeSingle();

    if (tErr || !target) {
      return NextResponse.json(
        {
          error:
            "This person is not in the group. Add them as a member first, then make them a group leader.",
        },
        { status: 404 }
      );
    }

    if (target.membership_status !== "approved") {
      return NextResponse.json(
        {
          error:
            "This person is not an approved member yet. Approve the membership before making them a group leader.",
        },
        { status: 400 }
      );
    }

    if (body.member_role === "member" && target.member_role === "leader") {
      const { data: all } = await auth.admin
        .from("mobilize_group_members")
        .select("user_id, member_role")
        .eq("group_id", id)
        .eq("membership_status", "approved");

      const leaderCount =
        all?.filter((r: { member_role: string }) => r.member_role === "leader").length ?? 0;
      if (leaderCount <= 1) {
        return NextResponse.json(
          { error: "Cannot remove the last leader. Promote another leader first." },
          { status: 400 }
        );
      }
    }

    const promotedToLeader = body.member_role === "leader" && target.member_role !== "leader";
    const memberPatch: {
      member_role: string;
      leader_terms_accepted_at?: string | null;
      leader_terms_version?: number | null;
    } = {
      member_role: body.member_role,
    };
    if (promotedToLeader) {
      memberPatch.leader_terms_accepted_at = null;
      memberPatch.leader_terms_version = null;
    }

    const { data, error } = await auth.admin
      .from("mobilize_group_members")
      .update(memberPatch)
      .eq("group_id", id)
      .eq("user_id", memberUserId)
      .select("*")
      .maybeSingle();

    if (error) return NextResponse.json({ error: explainGroupLeaderError(error.message) }, { status: 500 });
    if (!data) return NextResponse.json({ error: "Member row not found." }, { status: 404 });

    const sync = await syncPlatformRoleForMobilizeGroupLeader(
      auth.admin,
      memberUserId,
      body.member_role
    );
    // The group seat is already saved. A platform-role sync failure must not
    // surface as "not authenticated" / unauthorized after a successful promotion.
    if (!sync.ok) {
      console.error("[sync-group-leader-platform-role]", sync.error);
    }

    if (promotedToLeader) {
      const { data: group } = await auth.admin
        .from("mobilize_groups")
        .select("name")
        .eq("id", id)
        .maybeSingle();
      await sendGroupLeaderAssignedEmail(auth.admin, {
        userId: memberUserId,
        groupId: id,
        groupName: String(group?.name ?? "your group"),
        triggeredByUserId: auth.userId,
      });
    }

    return NextResponse.json({ membership: data });
  }

  const nextStatus = body.membership_status;
  if (nextStatus !== "approved" && nextStatus !== "rejected") {
    return NextResponse.json(
      { error: "membership_status must be approved or rejected, or send member_role." },
      { status: 400 }
    );
  }

  const { data: before } = await auth.admin
    .from("mobilize_group_members")
    .select("membership_status")
    .eq("group_id", id)
    .eq("user_id", memberUserId)
    .maybeSingle();

  const { data, error } = await auth.admin
    .from("mobilize_group_members")
    .update({ membership_status: nextStatus })
    .eq("group_id", id)
    .eq("user_id", memberUserId)
    .select("*")
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Member row not found." }, { status: 404 });

  if (nextStatus === "approved" && before?.membership_status !== "approved") {
    await insertGroupJoinActivity({
      supabase: auth.admin,
      userId: memberUserId,
      groupId: id,
    });
  }

  return NextResponse.json({ membership: data });
}
