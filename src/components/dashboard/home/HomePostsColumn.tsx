"use client";

import { FONT, f, u } from "@/components/dashboard/home/home-scale";
import { useMobilizeToast } from "@/components/mobilize/MobilizeToastProvider";
import { MobilizeSocialPostCard } from "@/components/mobilize/social/MobilizeSocialPostCard";
import {
  MobilizeSocialPostEditor,
  type ComposerLauncherApi,
  type MobilizePostCommentsPolicy,
} from "@/components/mobilize/social/MobilizeSocialPostEditor";
import { useDashboardUser } from "@/contexts/DashboardUserContext";
import type { DashboardHomeData } from "@/lib/dashboard/load-dashboard-home";
import { publicAssetSrc } from "@/lib/media/public-asset-url";
import { PROFILE_POST_TARGET, type ComposerPostTarget } from "@/lib/mobilize/social/composer-post-target";
import {
  canCommentOnUnifiedPost,
  feedPostCommentConfig,
  feedPostReactionUrl,
} from "@/lib/mobilize/social/feed-post-urls";
import type { FeedPostCategory } from "@/lib/mobilize/social/feed-types";
import type { FptnNewsArticle } from "@/lib/news/fptn-news";
import { Avatar, Box, Button, Typography } from "@mui/material";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

const TABS = [
  ["all", "All Posts"],
  ["following", "Following"],
  ["groups", "My Groups"],
  ["news", "News"],
] as const;

const CATEGORIES: { value: FeedPostCategory; label: string }[] = [
  { value: "poll", label: "Poll" },
  { value: "prayer_request", label: "Prayer Request" },
  { value: "answered_prayer", label: "Answered Prayer" },
];

const cardSx = {
  bgcolor: "#fff",
  borderRadius: "18px",
  boxShadow: "0 0 7.5px rgba(0,0,0,0.25)",
  color: "#1f2937",
} as const;

const actionSx = {
  display: "inline-flex",
  alignItems: "center",
  gap: "6px",
  px: "6px",
  minHeight: 32,
  border: "none",
  borderRadius: "8px",
  bgcolor: "transparent",
  color: "#4b5563",
  fontFamily: FONT.inter,
  fontWeight: 500,
  fontSize: 13,
  whiteSpace: "nowrap",
  textDecoration: "none",
  cursor: "pointer",
  "&:hover": { bgcolor: "#f3f4f6" },
  "&:disabled": { opacity: 0.5, cursor: "default" },
} as const;

function NewsCard({ article }: { article: FptnNewsArticle }) {
  return (
    <Box
      component={Link}
      href={`/news/${article.slug}`}
      sx={{ ...cardSx, display: "block", p: { xs: "16px", sm: "19px 20px" }, textDecoration: "none" }}
    >
      <Typography sx={{ fontWeight: 700, fontSize: 16, color: "#111827" }}>FPTN News</Typography>
      {article.category ? <Typography sx={{ fontSize: 14, color: "#6b7280" }}>{article.category}</Typography> : null}
      <Box sx={{ mt: "14px", borderRadius: "10px", overflow: "hidden", bgcolor: "#f3f4f6" }}>
        {article.imageUrl ? (
          <Box component="img" src={article.imageUrl} alt="" loading="lazy" sx={{ display: "block", width: "100%", aspectRatio: "650 / 340", objectFit: "cover" }} />
        ) : null}
        <Typography sx={{ p: "14px 16px", fontFamily: FONT.serif, fontWeight: 900, fontSize: 19, lineHeight: 1.25, color: "#000" }}>
          {article.title}
        </Typography>
      </Box>
    </Box>
  );
}

export function HomePostsColumn({ data }: { data: DashboardHomeData }) {
  const router = useRouter();
  const toast = useMobilizeToast();
  const me = useDashboardUser();
  const isSuperAdmin = me.role_names.includes("super_admin");
  const primary = data.primaryGroup;
  const primaryTarget: ComposerPostTarget | null = primary
    ? { type: "group", groupId: primary.id, name: primary.name }
    : null;

  const [tab, setTab] = useState<(typeof TABS)[number][0]>("all");
  const [html, setHtml] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [category, setCategory] = useState<FeedPostCategory | null>(null);
  const [policy, setPolicy] = useState<MobilizePostCommentsPolicy>("everyone");
  const [target, setTarget] = useState<ComposerPostTarget>(primaryTarget ?? PROFILE_POST_TARGET);
  const [posting, setPosting] = useState(false);

  // Only group leaders can restrict comments, and only on their own group.
  const canSetPolicy = Boolean(primary?.isLeader && target.type === "group" && target.groupId === primary.id);
  const posts = tab === "following" ? data.followingPosts : tab === "groups" ? data.groupPosts : data.posts;
  const canPost = Boolean(html.replace(/<[^>]+>/g, "").trim()) || images.length > 0;

  function openWithCategory(api: ComposerLauncherApi, next: FeedPostCategory) {
    // Categories exist on group posts only.
    if (target.type !== "group" && !primaryTarget) {
      toast("Join a life group to share polls and prayer requests.", "info");
      return;
    }
    if (target.type !== "group" && primaryTarget) setTarget(primaryTarget);
    setCategory(next);
    api.open("compose");
  }

  async function publish(contentHtml: string, meta?: { postTarget: ComposerPostTarget }) {
    const to = meta?.postTarget ?? target;
    if (!canPost) return;
    setPosting(true);
    try {
      const payload: Record<string, unknown> = { content_html: contentHtml, image_urls: images };
      if (to.type === "group") {
        if (category) payload.post_category = category;
        if (canSetPolicy) payload.comments_policy = policy;
      }
      const response = await fetch(
        to.type === "group"
          ? `/api/mobilize/groups/${to.groupId}/messages`
          : `/api/mobilize/social/profiles/${me.id}/posts`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify(payload),
        }
      );
      const body = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) {
        toast(body?.error || "Could not publish this post.", "error");
        return;
      }
      setHtml("");
      setImages([]);
      setCategory(null);
      toast("Post published.", "success");
      router.refresh();
    } catch {
      toast("Could not publish this post. Check your connection and try again.", "error");
    } finally {
      setPosting(false);
    }
  }

  const launcher = (api: ComposerLauncherApi) => (
    <Box sx={{ p: "17px", display: "flex", flexDirection: "column", gap: "14px" }}>
      <Box sx={{ display: "flex", alignItems: "center", gap: "14px" }}>
        <Avatar src={me.avatar_url ? publicAssetSrc(me.avatar_url) : undefined} alt="" sx={{ width: 58, height: 58, bgcolor: "#263238" }}>
          {(me.display_name ?? me.email ?? "?").charAt(0).toUpperCase()}
        </Avatar>
        <Box>
          <Box
            component={canSetPolicy ? "button" : "span"}
            type={canSetPolicy ? "button" : undefined}
            title={canSetPolicy ? "Change who can comment" : undefined}
            onClick={canSetPolicy ? () => setPolicy(policy === "everyone" ? "leaders_only" : "everyone") : undefined}
            sx={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              px: "12px",
              py: "4px",
              border: "1px solid #d1d5db",
              borderRadius: 99,
              bgcolor: "#fff",
              color: "#111827",
              fontFamily: FONT.poppins,
              fontWeight: 500,
              fontSize: 12.5,
              cursor: canSetPolicy ? "pointer" : "default",
            }}
          >
            {canSetPolicy && policy === "leaders_only" ? "Only leaders can comment" : "Everyone can comment"}
            {canSetPolicy ? <Box component="img" src="/home/chevron.svg" alt="" sx={{ width: 10 }} /> : null}
          </Box>
          <Typography sx={{ mt: "3px", fontFamily: FONT.poppins, fontWeight: 600, fontSize: 13.5, color: "#6b6b6b" }}>Create a post</Typography>
        </Box>
      </Box>
      <Box
        component="button"
        type="button"
        disabled={api.busy}
        onClick={() => api.open("compose")}
        sx={{
          position: "relative",
          height: 86,
          p: "12px",
          display: "flex",
          alignItems: "flex-start",
          border: "1px solid #bfdbfe",
          borderRadius: "8px",
          bgcolor: "#fff",
          color: api.draftText ? "#111827" : "#6b7280",
          fontFamily: FONT.inter,
          fontSize: 16,
          textAlign: "left",
          cursor: "text",
        }}
      >
        <Box component="span" sx={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
          {api.draftText || "What's on your mind?"}
        </Box>
        <Box component="span" sx={{ position: "absolute", right: 10, bottom: 6, fontSize: 13, color: "#8b8f94" }}>
          {api.charCount.toLocaleString("en-US")} / {api.maxChars.toLocaleString("en-US")}
        </Box>
      </Box>
      <Box sx={{ pt: "12px", borderTop: "1px solid #e5e7eb", display: "flex", flexWrap: "wrap", alignItems: "center", rowGap: "6px", columnGap: "2px" }}>
        <Box component="button" type="button" disabled={api.busy} onClick={() => api.open("image")} sx={actionSx}>
          <Box component="img" src="/home/photo.svg" alt="" sx={{ height: 17 }} /> Photo
        </Box>
        <Box component="button" type="button" disabled={api.busy} onClick={() => api.open("video")} sx={actionSx}>
          <Box component="img" src="/home/video.svg" alt="" sx={{ height: 15 }} /> Video
        </Box>
        <Box component={Link} href="/dashboard/notifications" sx={actionSx}>
          <Box component="img" src="/home/mission.svg" alt="" sx={{ height: 16 }} /> Mission Update
        </Box>
        <Box component="button" type="button" disabled={api.busy} onClick={() => openWithCategory(api, "poll")} sx={actionSx}>
          <Box component="img" src="/home/poll.svg" alt="" sx={{ height: 16 }} /> Poll
        </Box>
        <Box component="button" type="button" disabled={api.busy} onClick={() => openWithCategory(api, "prayer_request")} sx={actionSx}>
          <Box component="img" src="/home/prayer.svg" alt="" sx={{ height: 17 }} /> Prayer Request
        </Box>
        <Button
          disabled={api.busy}
          onClick={() => (api.canSubmit ? api.submit() : api.open("compose"))}
          sx={{
            ml: "auto",
            px: "20px",
            py: "5px",
            borderRadius: 99,
            bgcolor: "#fee77c",
            color: "#374151",
            fontFamily: FONT.poppins,
            fontWeight: 700,
            fontSize: 14,
            textTransform: "none",
            "&:hover": { bgcolor: "#fddc4a" },
          }}
        >
          {posting ? "Posting…" : "Post"}
        </Button>
      </Box>
    </Box>
  );

  const emptyText =
    tab === "news" ? "No news is available yet." : tab === "following" ? "Posts from people you follow will appear here." : "No posts in this view yet.";

  return (
    <Box
      sx={{
        minWidth: 0,
        bgcolor: { xs: "transparent", sm: "#fff" },
        border: { xs: "none", sm: "1px solid #e5e7eb" },
        borderRadius: u(15),
        pb: { xs: 0, sm: u(42.5) },
      }}
    >
      {/* Centered feed: 690px inside a 1072px panel, so both sides keep a margin. */}
      <Box sx={{ mx: "auto", width: { xs: "100%", sm: "min(calc(100% - 48px), max(610px, calc(690 * var(--u))))" } }}>
        <Box
          role="tablist"
          aria-label="Posts"
          sx={{ display: "flex", gap: { xs: "22px", sm: u(40) }, px: { xs: "4px", sm: u(35) }, borderBottom: "1px solid #e5e7eb", overflowX: "auto", scrollbarWidth: "none" }}
        >
          {TABS.map(([id, label]) => (
            <Box
              key={id}
              component="button"
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              sx={{
                flexShrink: 0,
                px: "4px",
                pt: u(20),
                pb: u(20),
                border: "none",
                borderBottom: `2.5px solid ${tab === id ? "#fc0" : "transparent"}`,
                bgcolor: "transparent",
                color: tab === id ? "#111827" : "#6b7280",
                fontFamily: FONT.inter,
                fontWeight: tab === id ? 600 : 500,
                fontSize: f(17.7, 14.5),
                cursor: "pointer",
              }}
            >
              {label}
            </Box>
          ))}
        </Box>

        <Box sx={{ mt: "18px", display: "flex", flexDirection: "column", gap: "17px" }}>
          <Box sx={{ bgcolor: "#fff", border: "1px solid #e5e7eb", borderRadius: "12px", boxShadow: "0 1px 1px rgba(0,0,0,0.05)" }}>
            <MobilizeSocialPostEditor
              value={html}
              onChange={setHtml}
              disabled={posting}
              surface="light"
              launcher
              renderLauncher={launcher}
              brandAccent
              avatarUrl={me.avatar_url}
              avatarFallback={me.display_name ?? me.email ?? "?"}
              imageUrls={images}
              onImageUrlsChange={setImages}
              headingLabel="Create a post"
              postTargetPicker
              postTarget={target}
              onPostTargetChange={(next) => {
                setTarget(next);
                if (next.type !== "group") setCategory(null);
              }}
              onPost={(content, meta) => void publish(content, meta)}
              posting={posting}
              canPost={canPost}
            >
              {target.type === "group" ? (
                <Box sx={{ display: "flex", gap: 0.75, flexWrap: "wrap", mt: 1 }}>
                  {CATEGORIES.map((item) => {
                    const active = category === item.value;
                    return (
                      <Button
                        key={item.value}
                        size="small"
                        aria-pressed={active}
                        onClick={() => setCategory(active ? null : item.value)}
                        sx={{ px: 1.5, borderRadius: 99, textTransform: "none", fontWeight: 700, color: active ? "#111" : "#374151", bgcolor: active ? "#fee77c" : "#f3f4f6" }}
                      >
                        {item.label}
                      </Button>
                    );
                  })}
                </Box>
              ) : null}
            </MobilizeSocialPostEditor>
          </Box>

          {tab === "news"
            ? data.news.map((article) => <NewsCard key={article.id} article={article} />)
            : posts.map((post) => {
                const reactionUrl = feedPostReactionUrl(post);
                const commentConfig = feedPostCommentConfig(post);
                if (!reactionUrl || !commentConfig.commentsUrl) return null;
                return (
                  <MobilizeSocialPostCard
                    key={post.id}
                    post={post}
                    canComment={canCommentOnUnifiedPost(post, { isApproved: true, isSuperAdmin })}
                    commentConfig={commentConfig}
                    reactionUrl={reactionUrl}
                    showGroupBadge
                    layout="homeFeed"
                    viewerAvatarUrl={me.avatar_url}
                    viewerDisplayName={me.display_name ?? me.email}
                    viewerUserId={me.id}
                    viewerIsSuperAdmin={isSuperAdmin}
                  />
                );
              })}
          {(tab === "news" ? data.news.length : posts.length) === 0 ? (
            <Box sx={{ ...cardSx, p: "24px", textAlign: "center", color: "#4b5563" }}>{emptyText}</Box>
          ) : (
            <Button
              component={Link}
              href={tab === "news" ? "/dashboard/news" : "/dashboard/mobilize/home"}
              sx={{ alignSelf: "center", color: "#2563eb", fontWeight: 600, textTransform: "none" }}
            >
              {tab === "news" ? "See all news" : "See more posts"}
            </Button>
          )}
        </Box>
      </Box>
    </Box>
  );
}
