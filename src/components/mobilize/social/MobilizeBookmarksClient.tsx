"use client";

import { MobilizeSectionEmptyState } from "@/components/mobilize/MobilizeSectionEmptyState";
import { MobilizeSocialPostCard } from "@/components/mobilize/social/MobilizeSocialPostCard";
import { BOOKMARKS_EMPTY } from "@/lib/mobilize/social/social-empty-copy";
import type { UnifiedFeedPost } from "@/lib/mobilize/social/feed-types";
import {
  canCommentOnUnifiedPost,
  feedPostCommentConfig,
  feedPostReactionUrl,
} from "@/lib/mobilize/social/feed-post-urls";
import {
  dashboardLightPageIntroSx,
  dashboardMobileHiddenPageTitleSx,
} from "@/lib/dashboard/dashboard-light-page-sx";
import { SOCIAL_HUB_LIGHT_BG } from "@/lib/mobilize/social/social-hub-surface";
import { mobilizeMobilePageRootSx } from "@/lib/mobilize/mobilize-ui-surface";
import { mobilizePanelTheme } from "@/theme/mobilize-content-theme";
import { useDashboardUser } from "@/contexts/DashboardUserContext";
import { Box, CircularProgress, ThemeProvider, Typography } from "@mui/material";
import { useCallback, useEffect, useState } from "react";

export function MobilizeBookmarksClient() {
  const me = useDashboardUser();
  const viewerName = [me.first_name, me.last_name].filter(Boolean).join(" ") || me.display_name || me.email;
  const [posts, setPosts] = useState<UnifiedFeedPost[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/mobilize/social/bookmarks");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load bookmarks.");
      setPosts(json.posts ?? []);
    } catch {
      setPosts([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    // Same light chrome as My Groups: gray container, dark type, white cards.
    <ThemeProvider theme={mobilizePanelTheme}>
      <Box
        sx={mobilizeMobilePageRootSx({
          bgcolor: SOCIAL_HUB_LIGHT_BG,
          color: "text.primary",
          borderRadius: { xs: 0, sm: 2 },
          border: { xs: "none", sm: "1px solid rgba(0,0,0,0.06)" },
          p: { xs: 0, sm: 2, md: 2.5 },
          pt: { sm: 2, md: 2.5 },
          boxSizing: "border-box",
          width: "100%",
          flex: "0 0 auto",
          height: "auto",
          maxHeight: "none",
          minHeight: 0,
          overflow: "visible",
          pb: { xs: 3, sm: 4 },
        })}
      >
        <Box
          sx={{
            width: "100%",
            maxWidth: 685,
            mx: "auto",
            px: { xs: 2, sm: 0 },
            boxSizing: "border-box",
          }}
        >
          <Typography variant="h4" fontWeight={700} gutterBottom sx={dashboardMobileHiddenPageTitleSx}>
            My saved
          </Typography>
          <Typography variant="body2" sx={dashboardLightPageIntroSx}>
            Posts you bookmarked from your feed and groups.
          </Typography>

          {loading ? (
            <Box sx={{ display: "flex", justifyContent: "center", py: 6 }}>
              <CircularProgress size={28} />
            </Box>
          ) : !posts.length ? (
            <MobilizeSectionEmptyState
              fill
              layout="stacked"
              title={BOOKMARKS_EMPTY.title}
              description={BOOKMARKS_EMPTY.description}
            />
          ) : (
            <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
              {posts.map((post) => {
                const reactionUrl = feedPostReactionUrl(post);
                const commentConfig = feedPostCommentConfig(post);
                if (!reactionUrl || !commentConfig.commentsUrl) return null;
                return (
                  <MobilizeSocialPostCard
                    key={post.id}
                    post={post}
                    canComment={canCommentOnUnifiedPost(post, { isApproved: true })}
                    commentConfig={commentConfig}
                    reactionUrl={reactionUrl}
                    showGroupBadge
                    initiallyBookmarked
                    viewerAvatarUrl={me.avatar_url}
                    viewerDisplayName={viewerName}
                    viewerUserId={me.id}
                    onBookmarkChange={(saved) => {
                      if (!saved) setPosts((prev) => prev.filter((item) => item.id !== post.id));
                    }}
                  />
                );
              })}
            </Box>
          )}
        </Box>
      </Box>
    </ThemeProvider>
  );
}
