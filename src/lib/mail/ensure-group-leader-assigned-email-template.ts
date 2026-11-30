import type { SupabaseClient } from "@supabase/supabase-js";

export const GROUP_LEADER_ASSIGNED_EMAIL_TEMPLATE = {
  template_key: "group_leader_assigned",
  subject: "You are now a leader of {group_name}",
  body_html: `<p>Hello {user_fullname},</p>
<p>You have been assigned as a leader of <strong>{group_name}</strong>.</p>
<p>Sign in to the Command Center and review the Leader Data Access &amp; Member Communication Agreement. You will be asked to accept those terms before you continue as a leader.</p>
<p><a href="{group_url}">Open {group_name}</a></p>
<p>If the button does not work, copy and paste this link into your browser:<br/>{group_url}</p>
<p>— {app_name}</p>`,
} as const;

/** Inserts the group-leader template when missing (does not overwrite admin edits). */
export async function ensureGroupLeaderAssignedEmailTemplate(admin: SupabaseClient): Promise<void> {
  const { error } = await admin.from("email_templates").upsert(
    {
      template_key: GROUP_LEADER_ASSIGNED_EMAIL_TEMPLATE.template_key,
      subject: GROUP_LEADER_ASSIGNED_EMAIL_TEMPLATE.subject,
      body_html: GROUP_LEADER_ASSIGNED_EMAIL_TEMPLATE.body_html,
    },
    { onConflict: "template_key", ignoreDuplicates: true }
  );
  if (error) throw new Error(error.message);
}
