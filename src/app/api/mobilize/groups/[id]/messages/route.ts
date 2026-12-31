import { NextResponse } from "next/server";
import { sanitizeAnnouncementImageUrls } from "@/lib/mobilize/announcement-images";
import { insertGroupPostActivity } from "@/lib/community/group-activity-feed";
import { loadMobilizeImageUploadLimits } from "@/lib/mobilize/image-upload-limits";
import { isMobilizeSuperAdmin } from "@/lib/mobilize/mobilize-content-access";
import { getMobilizeWallPostAccess } from "@/lib/mobilize/mobilize-wall-post-access";
import { requireMobilizeRead } from "@/lib/mobilize/mobilize-api";
import { enrichGroupMessages } from "@/lib/mobilize/social/enrich-group-messages";
import {
  feedPostHasVisibleContent,
  normalizeFeedContent,
  validateMobilizeFeedPostLength,
} from "@/lib/mobilize/social/sanitize-feed-html";

type Ctx = { params: Promise<{ id: string }> };

async function isApprovedMember(
  admin: import("@supabase/supabase-js").SupabaseClient,
  groupId: string,
  userId: string
) {
  const { data } = await admin
    .from("mobilize_group_members")
    .select("membership_status, member_role")
    .eq("group_id", groupId)
    .eq("user_id", userId)
    .maybeSingle();
  return data?.membership_status === "approved"
    ? (data as { membership_status: string; member_role: string })
    : null;
}

export async function GET(req: Request, ctx: Ctx) {
  const auth = await requireMobilizeRead();
  if (auth instanceof NextResponse) return auth;
  const { id } = await ctx.params;
  const url = new URL(req.url);
  const limit = Math.min(100, Math.max(1, Number(url.searchParams.get("limit") || 30)));
  const before = url.searchParams.get("before");

  if (!isMobilizeSuperAdmin(auth.roleNames) && !(await isApprovedMember(auth.admin, id, auth.userId))) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  let q = auth.admin
    .from("mobilize_group_messages")
    .select("id, group_id, author_id, content, content_html, comments_policy, image_urls, created_at, pinned_at")
    .eq("group_id", id)
    .order("pinned_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .limit(limit);

  if (before) {
    q = q.lt("created_at", before);
  }

  const { data, error } = await q;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const messages = await enrichGroupMessages(auth.admin, auth.userId, data ?? []);
  return NextResponse.json({ messages });
}

export async function POST(req: Request, ctx: Ctx) {
  const auth = await requireMobilizeRead();
  if (auth instanceof NextResponse) return auth;
  const { id } = await ctx.params;

  const access = await getMobilizeWallPostAccess(auth.admin, id, auth.userId);
  if (!access) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }
  if (!access.canPost) {
    return NextResponse.json({ error: "Only group leaders can post on this wall." }, { status: 403 });
  }

  const body = (await req.json()) as {
    content?: string;
    content_html?: string;
    comments_policy?: string;
    image_urls?: unknown;
    post_category?: string;
  };
  const category = ["poll", "prayer_request", "answered_prayer"].includes(body.post_category ?? "")
    ? body.post_category
    : null;
  const normalized = normalizeFeedContent(body);
  const lengthError = validateMobilizeFeedPostLength(normalized.content);
  if (lengthError) return NextResponse.json({ error: lengthError }, { status: 400 });
  const content = normalized.content;
  const content_html = normalized.content_html;
  const limits = await loadMobilizeImageUploadLimits(auth.admin);
  const image_urls = sanitizeAnnouncementImageUrls(
    body.image_urls,
    limits.groups_image_max_count
  );
  if (image_urls === null) {
    return NextResponse.json({ error: "Invalid image URLs." }, { status: 400 });
  }
  if (!feedPostHasVisibleContent({ content, content_html }, image_urls.length)) {
    return NextResponse.json({ error: "Add text, a video, or at least one image." }, { status: 400 });
  }

  let comments_policy: "everyone" | "leaders_only" = "everyone";
  if (access.isLeader) {
    comments_policy = body.comments_policy === "leaders_only" ? "leaders_only" : "everyone";
  }

  const row: Record<string, unknown> = {
    group_id: id,
    author_id: auth.userId,
    content,
    content_html,
    comments_policy,
    image_urls,
  };
  if (category) row.post_category = category;
  let { data, error } = await auth.admin.from("mobilize_group_messages").insert(row).select("*").single();
  if (error && category && /post_category/i.test(error.message)) {
    delete row.post_category;
    ({ data, error } = await auth.admin.from("mobilize_group_messages").insert(row).select("*").single());
  }

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await insertGroupPostActivity({
    supabase: auth.admin,
    userId: auth.userId,
    groupId: id,
    hasText: Boolean(content),
    hasImages: image_urls.length > 0,
    isLeader: access.isLeader,
  });

  return NextResponse.json({ message: data });
}
