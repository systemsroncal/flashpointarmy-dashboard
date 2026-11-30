import { NextResponse } from "next/server";
import { requireMobilizeRead } from "@/lib/mobilize/mobilize-api";
import {
  MOBILIZE_GROUP_LEADER_TERMS_SECTION_IDS,
  MOBILIZE_GROUP_LEADER_TERMS_VERSION,
} from "@/lib/mobilize/group-leader-terms";

export async function POST(req: Request) {
  const auth = await requireMobilizeRead();
  if (auth instanceof NextResponse) return auth;

  let groupIds: string[] = [];
  let termsVersion: number | null = null;
  let sectionIds: string[] = [];
  let confirmedAll = false;
  try {
    const body = (await req.json()) as {
      group_ids?: string[];
      terms_version?: number;
      section_ids?: string[];
      confirmed_all?: boolean;
    };
    if (Array.isArray(body.group_ids)) {
      groupIds = body.group_ids.filter((id) => typeof id === "string" && id.trim()).map((id) => id.trim());
    }
    termsVersion = typeof body.terms_version === "number" ? body.terms_version : null;
    sectionIds = Array.isArray(body.section_ids)
      ? body.section_ids.filter((id) => typeof id === "string")
      : [];
    confirmedAll = body.confirmed_all === true;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  if (termsVersion !== MOBILIZE_GROUP_LEADER_TERMS_VERSION || !confirmedAll) {
    return NextResponse.json({ error: "Accept the current terms to continue." }, { status: 400 });
  }
  const expected = [...MOBILIZE_GROUP_LEADER_TERMS_SECTION_IDS].sort().join(",");
  const received = [...new Set(sectionIds)].sort().join(",");
  if (expected !== received) {
    return NextResponse.json({ error: "Accept every section to continue." }, { status: 400 });
  }
  if (!groupIds.length) {
    return NextResponse.json({ error: "No groups to accept." }, { status: 400 });
  }

  const now = new Date().toISOString();
  const { data, error } = await auth.admin
    .from("mobilize_group_members")
    .update({
      leader_terms_accepted_at: now,
      leader_terms_version: MOBILIZE_GROUP_LEADER_TERMS_VERSION,
    })
    .eq("user_id", auth.userId)
    .eq("member_role", "leader")
    .eq("membership_status", "approved")
    .in("group_id", groupIds)
    .select("group_id");

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const acceptedIds = (data ?? []).map((row) => row.group_id as string);
  if (acceptedIds.length) {
    const { error: logError } = await auth.admin.from("mobilize_leader_terms_acceptances").insert(
      acceptedIds.map((groupId) => ({
        user_id: auth.userId,
        group_id: groupId,
        terms_version: MOBILIZE_GROUP_LEADER_TERMS_VERSION,
        accepted_at: now,
      }))
    );
    if (logError) {
      return NextResponse.json({ error: logError.message }, { status: 500 });
    }
  }

  return NextResponse.json({
    ok: true,
    accepted_count: acceptedIds.length,
    accepted_at: now,
    terms_version: MOBILIZE_GROUP_LEADER_TERMS_VERSION,
  });
}
