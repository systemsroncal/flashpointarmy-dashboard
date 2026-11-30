import { loadModulePermissions } from "@/lib/auth/load-permissions";
import { MODULE_SLUGS } from "@/config/modules";
import { can } from "@/types/permissions";
import { sendTemplatedEmail, type TemplateKey } from "@/lib/mail/send-templated-email";
import { createClient } from "@/utils/supabase/server";
import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth/server-session";

const ALLOWED = new Set<TemplateKey>([
  "verify_email",
  "password_reset",
  "local_leader_assigned",
  "gathering_created",
  "register_otp",
  "certificate_request_approved",
  "certificate_request_rejected",
  "mission_update_new",
  "account_verified",
  "group_leader_assigned",
]);

const DEMO_SHORTCODES = {
  user_fullname: "Jane D.",
  user_email: "jane.doe@example.com",
  validateemail_url: "https://example.com/auth/verify?token=demo",
  resetpassword_url: "https://example.com/auth/reset-password?token=demo",
  gathering_title: "Sunday community gathering",
  gathering_url: "https://example.com/dashboard/gatherings/demo",
  app_name:
    "FlashPoint Army Chapters Command Center - Connect. Grow. Lead. Mobile. Impact Your City.",
  otp: "123456",
  course_title: "Biblical Citizenship",
  admin_note: "Please continue with your next step.",
  admin_note_html: "<p><strong>Note from our team:</strong> Please continue with your next step.</p>",
  mission_briefing_url: "https://example.com/dashboard/training/mission-briefing",
  training_url: "https://example.com/dashboard/training",
  mission_update_title: "New resources for your chapter",
  mission_update_url: "https://example.com/dashboard/notifications?update=demo",
  mission_update_preview_html:
    "<p>We published new guidance for local leaders. Sign in to read the full update and any attached resources.</p>",
  profile_url: "https://example.com/dashboard/mobilize/profile/demo",
  group_name: "Alabama Chapter",
  group_url: "https://example.com/dashboard/mobilize/groups/demo",
};

export async function POST(req: Request) {
  try {
    const authResult = await requireApiAuth();
  if ("response" in authResult) return authResult.response;
  const { supabase, user } = authResult;

    const permissions = await loadModulePermissions(supabase, user.id);
    if (!can(permissions, MODULE_SLUGS.emails, "update")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = (await req.json()) as { template_key?: string; to_email?: string };
    const templateKey = (body.template_key || "").trim() as TemplateKey;
    const toEmail = (body.to_email || "").trim().toLowerCase();
    if (!toEmail || !toEmail.includes("@")) {
      return NextResponse.json({ error: "Valid to_email required" }, { status: 400 });
    }
    if (!ALLOWED.has(templateKey)) {
      return NextResponse.json({ error: "Invalid template_key" }, { status: 400 });
    }

    await sendTemplatedEmail(templateKey, toEmail, DEMO_SHORTCODES, {
      triggeredByUserId: user.id,
    });

    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Send failed" },
      { status: 500 }
    );
  }
}
