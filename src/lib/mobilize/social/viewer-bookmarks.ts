import type { SupabaseClient } from "@supabase/supabase-js";
import type { UnifiedFeedPost } from "@/lib/mobilize/social/feed-types";

export type BookmarkKind = "profile_post" | "group_message";

export function viewerBookmarkKey(kind: BookmarkKind, id: string): string {
  return `${kind}:${id}`;
}

/** Which of these posts the viewer has already saved. */
export async function loadViewerBookmarkKeySet(
  admin: SupabaseClient,
  viewerId: string,
  refs: Array<{ post_kind: BookmarkKind; post_ref_id: string }>
): Promise<Set<string>> {
  const profileIds = [...new Set(refs.filter((r) => r.post_kind === "profile_post").map((r) => r.post_ref_id))];
  const messageIds = [...new Set(refs.filter((r) => r.post_kind === "group_message").map((r) => r.post_ref_id))];
  const keys = new Set<string>();

  const [profileRes, messageRes] = await Promise.all([
    profileIds.length
      ? admin
          .from("mobilize_social_bookmarks")
          .select("post_ref_id")
          .eq("user_id", viewerId)
          .eq("post_kind", "profile_post")
          .in("post_ref_id", profileIds)
      : Promise.resolve({ data: [] as Array<{ post_ref_id: string }> }),
    messageIds.length
      ? admin
          .from("mobilize_social_bookmarks")
          .select("post_ref_id")
          .eq("user_id", viewerId)
          .eq("post_kind", "group_message")
          .in("post_ref_id", messageIds)
      : Promise.resolve({ data: [] as Array<{ post_ref_id: string }> }),
  ]);

  for (const row of profileRes.data ?? []) {
    keys.add(viewerBookmarkKey("profile_post", row.post_ref_id as string));
  }
  for (const row of messageRes.data ?? []) {
    keys.add(viewerBookmarkKey("group_message", row.post_ref_id as string));
  }
  return keys;
}

export async function withViewerBookmarks(
  admin: SupabaseClient,
  viewerId: string,
  posts: UnifiedFeedPost[]
): Promise<UnifiedFeedPost[]> {
  if (!posts.length) return posts;
  const refs: Array<{ post_kind: BookmarkKind; post_ref_id: string }> = [];
  for (const post of posts) {
    if (post.kind === "profile_post" && post.post_id) {
      refs.push({ post_kind: "profile_post", post_ref_id: post.post_id });
    } else if (post.kind === "group_message" && post.message_id) {
      refs.push({ post_kind: "group_message", post_ref_id: post.message_id });
    }
  }
  const saved = await loadViewerBookmarkKeySet(admin, viewerId, refs);
  return posts.map((post) => {
    const refId = post.kind === "profile_post" ? post.post_id : post.message_id;
    if (!refId) return post;
    return {
      ...post,
      viewer_bookmarked: saved.has(viewerBookmarkKey(post.kind, refId)),
    };
  });
}
