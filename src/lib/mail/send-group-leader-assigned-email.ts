import type { SupabaseClient } from "@supabase/supabase-js";
import { getAppBaseUrl } from "@/lib/mail/app-base-url";
import { ensureGroupLeaderAssignedEmailTemplate } from "@/lib/mail/ensure-group-leader-assigned-email-template";
import { sendTemplatedEmail } from "@/lib/mail/send-templated-email";

function displayNameFromRow(row: {
  display_name?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  email?: string | null;
}): string {
  const dn = (row.display_name ?? "").trim();
  if (dn) return dn;
  const parts = [row.first_name, row.last_name]
    .map((v) => (typeof v === "string" ? v.trim() : ""))
    .filter(Boolean);
  if (parts.length) return parts.join(" ");
  return (row.email ?? "").trim() || "Member";
}

/** Notifies a member that they were assigned as a group leader. Does not throw. */
export async function sendGroupLeaderAssignedEmail(
  admin: SupabaseClient,
  input: { userId: string; groupId: string; groupName: string; triggeredByUserId?: string | null }
): Promise<void> {
  try {
    await ensureGroupLeaderAssignedEmailTemplate(admin);
    const [{ data: du }, authUserRes, siteBase] = await Promise.all([
      admin
        .from("dashboard_users")
        .select("email, display_name, first_name, last_name")
        .eq("id", input.userId)
        .maybeSingle(),
      admin.auth.admin.getUserById(input.userId),
      getAppBaseUrl(admin),
    ]);
    const row = du as {
      email?: string | null;
      display_name?: string | null;
      first_name?: string | null;
      last_name?: string | null;
    } | null;
    const email = row?.email?.trim() || authUserRes.data.user?.email?.trim() || "";
    if (!email) return;
    const groupUrl = `${siteBase.replace(/\/$/, "")}/dashboard/mobilize/groups/${input.groupId}`;
    await sendTemplatedEmail(
      "group_leader_assigned",
      email,
      {
        user_fullname: displayNameFromRow({ ...row, email }),
        user_email: email,
        group_name: input.groupName,
        group_url: groupUrl,
      },
      { triggeredByUserId: input.triggeredByUserId ?? null }
    );
  } catch (e) {
    console.error("[group-leader-assigned-email]", e instanceof Error ? e.message : e);
  }
}
